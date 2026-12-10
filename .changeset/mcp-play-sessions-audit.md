---
'@sugarcasino/mcp': major
---

Play session tools apply the security audit's limits.

- `open_play_session` rejects `durationHours` above 720 (30 days), which `play_session` refuses.
