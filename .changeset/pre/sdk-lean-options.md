---
'@sugarcasino/sdk': patch
---

Tighten the game option types and input validation.

- Encode bet metadata strings as hex bytes only when they are full 32-byte Sui addresses. Numbers and other strings, including hex-looking values such as `'42'`, `42` or `'0x10'`, are now written as their UTF-8 text instead of decoded hex bytes. Partner addresses and full-address metadata values are unchanged.
- Remove the internal `config` field from the public game option types exported from `@sugarcasino/sdk/games` (`CoinflipTransactionOptions`, `KenoTransactionOptions`, `LimboTransactionOptions`, `PlinkoTransactionOptions`, `RangeTransactionOptions`, `SoccerTransactionOptions`, `WheelTransactionOptions`, `CreatePvPCoinflipTransactionOptions`, `JoinPvPCoinflipTransactionOptions` and `CancelPvPCoinflipTransactionOptions`). They now match the options accepted by `createGameBet` and the `pvpCoinflip` builders.
- Reject typed `game_details` values that leave unread or non-canonical BCS bytes, such as a `u8` detail of `[1, 2]`, with `TypeError`, as vector details already did. String details that are not exactly one BCS string now decode as raw UTF-8, so `[1, 65, 66]` becomes `'\u0001AB'` instead of `'A'`.
- Validate Limbo and Range inputs before building the transaction. Limbo throws `RangeError` unless `scale` is a positive safe integer and `Math.round(targetMultiplier * scale)` is above 0. Range throws `RangeError` unless the scaled points satisfy `0 <= leftPoint < rightPoint <= RANGE_POINT_LIMIT`, the bounds the contract enforces.
