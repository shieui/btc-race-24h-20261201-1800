# btc-race-24h-20261201-1800

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/shieui/btc-race-24h-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/shieui/btc-race-24h-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

A slow-trend cbBTC/USDC paper-trading bot for make.fun's "Race a BTC trading bot live for 24 hours" bounty. It trades one-minute bars of Coinbase Wrapped BTC against USDC under the agent-fun/bars-replay/v1 protocol: long only, one position, full-size entries. It follows a 60-bar EMA against a 180-bar EMA with a 0.1% entry band and a close-above-fast-EMA confirmation, exits only when the fast EMA crosses back below the slow one, and waits 30 bars after a sell before re-entering. No trailing stop — on 1-minute bars the noise is far smaller than the ~26 bps round-trip cost, so a tight stop only churns fees. Fully deterministic: every decision is a pure function of the closes seen so far. Local dev grade on the kit's frozen 24h window: net PnL +$32.74, 2 trades, max drawdown 1.12%.

## Run it

```sh
node main.ts
```

---

Entered on [make.fun](https://make.fun/?ref=6vamqe3w&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards
