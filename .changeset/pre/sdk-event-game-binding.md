---
'@sugarcasino/sdk': patch
---

Bind parsed game events to the game named by their type.

- With `packageIds`, `parseGameEvent` and `parseSugarEvent` now read the game from the event type alone. The reported `module` no longer selects the game, a core bet result takes its game from the module of its game witness type argument (for example `coinflip::CoinFlip`), and a PvP event must be defined by the `pvp_coinflip` module.
- Recognize the real game witness type argument of a core `BetResultEvent`, such as `coinflip::CoinFlip` or `limbo::Limbo`, instead of only a type named `Game`. With `packageIds`, the witness package must also be listed; before, it was never checked for real events.
