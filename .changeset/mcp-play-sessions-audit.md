---
'@sugarcasino/mcp': major
---

Play session tools apply the security audit's limits.

- `open_play_session` defaults `durationHours` to 720 (30 days) and rejects more than 2160 (90 days), which `play_session` refuses.
- `get_play_session` reports `limit-reached` when every allowance of the session is used up, and the `status` of each allowance.
- `open_play_session` refuses to open while the paired wallet has a live or paused session for the local key, and no longer deletes the paused sessions of other devices: resume or close the session instead.
- `pause_play_session`, `resume_play_session` and `close_play_session` let the paired wallet pause, resume or close the session, in `build`, `dry-run` or `execute` with browser approval.
- `end_play_session` pauses the session instead of ending it, and `get_play_session` reports `paused`. A session bet on a paused session is refused with a hint to resume it.
