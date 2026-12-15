---
'@sugarcasino/sdk': minor
---

Add `parseBetResultGame` to `@sugarcasino/sdk/utils`: it reads the game of a `BetResultEvent` and the ID of the package that defines it from the event type alone. `parseGameEvent` and `parseSugarEvent` now read the witness only from the first type argument and only when its module is a Sugar game.
