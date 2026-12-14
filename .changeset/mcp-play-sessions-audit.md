---
'@sugarcasino/mcp': major
---

Play session tools apply the security audit's limits.

- `open_play_session` defaults `durationHours` to 720 (30 days) and rejects more than 2160 (90 days), which `play_session` refuses.
- `get_play_session` reports `limit-reached` when every allowance of the session is used up, and the `status` of each allowance.
- `open_play_session` refuses to open while the paired wallet has a live or paused session for the local key, and no longer deletes the paused sessions of other devices: resume or close the session instead.
- `pause_play_session`, `resume_play_session` and `close_play_session` let the paired wallet pause, resume or close the session, in `build`, `dry-run` or `execute` with browser approval.
- `open_play_session` creates a key for each opening, kept per paired wallet and network, and rejects a `gasFloat` above 1 SUI, and `config` or `providerUrl` in every mode. Its summary shows the session address, the stake limit per coin, the expiry, the gas and the partner.
- `open_play_session`, `pause_play_session`, `resume_play_session` and `close_play_session` refuse `execute` while the approval site is the hosted one, which shows game transactions only.
- Standard game tools refuse `gasBudget` with `executionWallet: "play-session"`, and the server signs no session bet below the default gas budget.
- `get_play_session` reports `open` while one coin can still be staked and lists the wallet's other sessions in `otherSessions`. `close_play_session` takes their `openingDigest` to close them without the key.
- `resume_play_session` refuses a session address that another key may sign for.
- `end_play_session` also returns the gas left on the local keys whose session is closed.
- `end_play_session` pauses the session instead of ending it, and `get_play_session` reports `paused`. A session bet on a paused session is refused with a hint to resume it.
