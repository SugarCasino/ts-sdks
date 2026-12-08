---
'@sugarcasino/mcp': major
---

Add play sessions, which let the server place standard game bets for the paired wallet without a funded local wallet.

- `open_play_session` prepares the opening the paired wallet approves once: a stake limit per coin, an expiry and the gas of the local play session key. `get_play_session` reads the session, and `end_play_session` ends it and returns the gas.
- Standard game tools accept `executionWallet: "play-session"`: the play session key signs, the stake comes from the paired wallet through its allowance and the payout returns to it.
- `config` overrides accept `packageIds.playSession`, `packageIds.playSessionOriginal` and `objectIds.playSessionRegistry`. The SDK has no default for them yet, so play sessions work only in `build` and `dry-run` with a custom `config`.
- `get_execution_status` no longer accepts `network`. It already ignored it and used the network of the request, so remove the argument from your calls.
