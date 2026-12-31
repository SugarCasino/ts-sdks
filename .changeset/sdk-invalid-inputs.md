---
'@sugarcasino/sdk': minor
---

Invalid values throw instead of falling back to a default.

- Coinflip and PvP Coinflip bets throw `RangeError` for a `side` other than `heads` or `tails`, which used to bet on heads.
- Play session calls throw `TypeError` when `packageIds.playSession` or `objectIds.playSessionRegistry` is empty, as on mainnet by default.
- `getGameParameters()` and `parseGameDetails()` throw `RangeError` for an unsupported game.
- `fromMoveI64()` throws `TypeError` for invalid `bits` instead of returning `0`.
- `getPlaySession()` returns the active or paused session of a key when the key also has an older, expired one.
