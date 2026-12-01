// Slow-trend cbBTC/USDC paper-trading bot for make.fun's
// btc-race-24h-20261201-1800 ("Race a BTC trading bot live for 24 hours").
//
// Protocol: agent-fun/bars-replay/v1, via the kit's SDK shim in vendor/.
// Long only, at most one position, full-size entries, deterministic:
// every decision is a pure function of the closes seen so far. No clock,
// no network, no files, no randomness.
//
// Strategy (written fresh for this entry):
//   * Keep an EMA of 60 one-minute closes (fast) and an EMA of 180
//     one-minute closes (slow), both seeded at the first close seen.
//   * ENTER (flat, at least 180 bars seen): fast EMA above slow EMA by
//     more than 0.1% AND the latest close above the fast EMA. The band
//     keeps flat, range-bound chop from triggering a buy; the close
//     check confirms the price itself is above its own short trend.
//   * EXIT (holding): fast EMA below slow EMA. No trailing stop: on
//     1-minute bars the noise is ~7 bps per bar while a round trip
//     costs ~26 bps, so a tight stop just churns the account through
//     fees. The slow cross is the only exit, which is also what caps
//     the loss on a falling window to roughly the cross lag.
//   * After a sell, wait 30 bars before buying again, so a cross that
//     flickers back and forth cannot re-enter immediately.
//   * Size: buy with all cash, sell the whole position. One order per
//     reply at most. max_slippage_bps 200: far above any normal
//     one-minute move (the dev window's largest was ~52 bps), far
//     below anything that would let a freak fill through.
//   * Nothing is traded before 180 bars: the slow EMA needs that much
//     history before its reading means anything.

import { runBars } from "./vendor/makefun-bars.ts";
import type { BarsState, Batch, OrderInput } from "./vendor/makefun-bars.ts";

const SYMBOL = "CBBTC";

// EMA spans, in bars.
const FAST_SPAN = 60;
const SLOW_SPAN = 180;
// Enter only once this many bars have been seen (the slow EMA's span).
const MIN_BARS = 180;
// Entry band: fast EMA must clear slow EMA by this fraction.
const ENTRY_BAND = 0.001;
// Bars to wait after a sell before buying again.
const REENTRY_COOLDOWN_BARS = 30;
// Slippage bound on every order, in bps.
const MAX_SLIPPAGE_BPS = 200;

const fastAlpha = 2 / (FAST_SPAN + 1);
const slowAlpha = 2 / (SLOW_SPAN + 1);

let barsSeen = 0;
let emaFast = 0;
let emaSlow = 0;
let lastSellSeq = -1_000_000;

// Reject a batch whose bars are malformed before the strategy runs: every
// bar must carry a finite close. A missing or non-finite close means the
// replay data cannot be trusted for that minute, so the whole batch is
// skipped instead of letting one bad bar move the EMAs.
function batchIsValid(batch: Batch): boolean {
  if (!Array.isArray(batch.bars)) return false;
  for (const b of batch.bars) {
    if (b === null || typeof b !== "object") return false;
    const c = Number((b as { c?: unknown }).c);
    if (!Number.isFinite(c)) return false;
  }
  return true;
}

// A reply must never emit more than one order, and a buy must never size
// above the cash actually available (a sell never above the quantity held).
// Every order the strategy builds passes through here before it leaves.
function guardOrders(orders: OrderInput[], state: BarsState): OrderInput[] {
  if (orders.length === 0) return orders;
  const order = orders[0];
  if (order.side === "buy") {
    const cash = state.cash;
    if (cash <= 0n) return [];
    if (
      order.notional_quote_units !== undefined &&
      order.notional_quote_units > cash
    ) {
      return [{ ...order, notional_quote_units: cash }];
    }
    return [order];
  }
  const held = state.positions.get(order.symbol);
  const qty = held === undefined ? 0n : held.qty;
  if (qty <= 0n || order.qty === undefined || order.qty > qty) return [];
  return [order];
}

function onBatch(state: BarsState, batch: Batch): OrderInput[] {
  if (state.warmingUp) return [];
  if (!batchIsValid(batch)) return [];

  const bar = batch.bars.find((b) => b.symbol === SYMBOL);
  if (bar === undefined) return [];

  const close = Number(bar.c);
  if (!Number.isFinite(close) || close <= 0) return [];

  barsSeen += 1;
  if (barsSeen === 1) {
    emaFast = close;
    emaSlow = close;
  } else {
    emaFast += (close - emaFast) * fastAlpha;
    emaSlow += (close - emaSlow) * slowAlpha;
  }

  const held = state.positions.get(SYMBOL);
  const qty = held === undefined ? 0n : held.qty;

  if (qty > 0n) {
    // Holding: exit only on the slow cross back.
    if (emaFast < emaSlow) {
      lastSellSeq = state.seq;
      return guardOrders(
        [{ side: "sell", symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIPPAGE_BPS }],
        state,
      );
    }
    return [];
  }

  // Flat: enter only on a confirmed slow uptrend.
  if (barsSeen < MIN_BARS) return [];
  if (state.seq - lastSellSeq < REENTRY_COOLDOWN_BARS) return [];
  if (emaFast <= emaSlow * (1 + ENTRY_BAND)) return [];
  if (close <= emaFast) return [];

  const cash = state.cash;
  if (cash <= 0n) return [];
  return guardOrders(
    [{ side: "buy", symbol: SYMBOL, notional_quote_units: cash, max_slippage_bps: MAX_SLIPPAGE_BPS }],
    state,
  );
}

await runBars({ onBatch });
