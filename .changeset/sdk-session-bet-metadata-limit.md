---
'@sugarcasino/sdk': patch
---

Play session bets throw `RangeError` for a `metadata` value above 64 encoded bytes, which `play_session` refuses.
