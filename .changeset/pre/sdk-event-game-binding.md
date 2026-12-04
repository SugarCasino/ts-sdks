---
'@sugarcasino/sdk': patch
---

Bind parsed game events to the game named by their type.

- With `packageIds`, `parseGameEvent` and `parseSugarEvent` read the game from the event type alone, not the reported `module`. A core bet result takes its game from the module of its witness type argument (for example `coinflip::CoinFlip`), and a PvP event must come from the `pvp_coinflip` module.
- A core `BetResultEvent` is recognized with its real witness type argument, such as `coinflip::CoinFlip` or `limbo::Limbo`, not only a type named `Game`. With `packageIds`, the witness package must also be listed; it was previously never checked for real events.
