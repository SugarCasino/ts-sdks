---
'@sugarcasino/sdk': patch
---

- With `packageIds`, `parseGameEvent` and `parseSugarEvent` now read the game from the event type alone. The reported `module` no longer selects the game, a core bet result must carry a `Game` type argument, and a PvP event must be defined by the `pvp_coinflip` module.
