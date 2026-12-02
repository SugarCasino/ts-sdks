---
'@sugarcasino/sdk': patch
---

- Encode bet metadata strings as hex bytes only when they are full 32-byte Sui addresses. Numbers and other strings, including hex-looking values such as `'42'`, `42` or `'0x10'`, are now written as their UTF-8 text instead of decoded hex bytes. Partner addresses and full-address metadata values are unchanged.
- Remove the internal `config` field from the public game option types exported from `@sugarcasino/sdk/games` (`CoinflipTransactionOptions`, `KenoTransactionOptions`, `LimboTransactionOptions`, `PlinkoTransactionOptions`, `RangeTransactionOptions`, `SoccerTransactionOptions`, `WheelTransactionOptions`, `CreatePvPCoinflipTransactionOptions`, `JoinPvPCoinflipTransactionOptions` and `CancelPvPCoinflipTransactionOptions`). They now match the options accepted by `createGameBet` and the `pvpCoinflip` builders.
