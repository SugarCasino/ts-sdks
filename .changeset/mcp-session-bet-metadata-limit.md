---
'@sugarcasino/mcp': patch
---

Standard game tools with `executionWallet: "play-session"` reject a `metadata` value above 64 encoded bytes before signing, which `play_session` refuses.
