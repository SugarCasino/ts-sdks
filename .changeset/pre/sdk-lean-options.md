---
'@sugarcasino/sdk': patch
---

Tighten the game option types and input validation.

- Bet metadata strings are encoded as hex bytes only when they are full 32-byte Sui addresses. Other values, including hex-looking `'42'`, `42` or `'0x10'`, are written as UTF-8 text. Partner addresses and full-address values are unchanged.
- The public game option types in `@sugarcasino/sdk/games` (`CoinflipTransactionOptions`, `KenoTransactionOptions`, `LimboTransactionOptions`, `PlinkoTransactionOptions`, `RangeTransactionOptions`, `SoccerTransactionOptions`, `WheelTransactionOptions`, `CreatePvPCoinflipTransactionOptions`, `JoinPvPCoinflipTransactionOptions` and `CancelPvPCoinflipTransactionOptions`) drop the internal `config` field and match what `createGameBet` and the `pvpCoinflip` builders accept.
- Typed `game_details` values that leave unread or non-canonical BCS bytes, such as a `u8` detail of `[1, 2]`, throw `TypeError`, as vector details already did. String details that are not exactly one BCS string decode as raw UTF-8, so `[1, 65, 66]` becomes `'\u0001AB'` instead of `'A'`.
- Limbo and Range inputs are validated before the transaction is built. Limbo throws `RangeError` unless `scale` is a positive safe integer and `Math.round(targetMultiplier * scale)` is above 0. Range throws `RangeError` unless the scaled points satisfy `0 <= leftPoint < rightPoint <= RANGE_POINT_LIMIT`, as the contract enforces.
