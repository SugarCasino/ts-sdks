---
'@sugarcasino/mcp': major
---

Play session tools apply the security audit's limits.

- `open_play_session` defaults `durationHours` to 720 (30 days) and rejects more than 8760 (a year), which `play_session` refuses.
- `get_play_session` reports `limit-reached` when every allowance of the session is used up, and the `status` of each allowance.
