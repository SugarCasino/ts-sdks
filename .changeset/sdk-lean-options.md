---
'@sugarcasino/sdk': patch
---

- Remove the internal `config` field from the public game option types exported from `@sugarcasino/sdk/games` (`CoinflipTransactionOptions`, `KenoTransactionOptions`, `LimboTransactionOptions`, `PlinkoTransactionOptions`, `RangeTransactionOptions`, `SoccerTransactionOptions`, `WheelTransactionOptions`, `CreatePvPCoinflipTransactionOptions`, `JoinPvPCoinflipTransactionOptions` and `CancelPvPCoinflipTransactionOptions`). They now match the options accepted by `createGameBet` and the `pvpCoinflip` builders.
