---
'@sugarcasino/mcp': minor
---

Play session, login and logout tools report what really happened.

- `end_play_session` still reports the pause when returning the gas of another key fails, and lists that failure in `refunds`.
- `end_play_session` keeps the status of an expired or used-up session, and submits nothing for a paused session without gas to return.
- `sugar_login` and `sugar_logout` reject invalid bridge options and environment variables instead of answering `pending`.
- `get_connection_status` accepts only `network`. It ignored `timeoutMs`, `maxBodyBytes` and `open`.
- The inspector no longer shows every `false` value as an error.
