---
'@sugarcasino/sdk': minor
---

Add `parseBetResultWitness` to `@sugarcasino/sdk/utils`: it reads the standard game and the normalized witness package address of a `BetResultEvent` from its type alone. `parseGameEvent` and `parseSugarEvent` now read the witness only from the first type argument and only when its module is a standard game.
