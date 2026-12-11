---
'@sugarcasino/passkey-wallet': minor
---

Ask for the passkey at every signature by default.

- `sessionDurationMs` now defaults to `0`, which keeps no session. Concurrent signatures queue, so each gets its own prompt. Set it, for example to 7 days, to keep the unlocked key in IndexedDB so signatures need no prompt until it expires, even after a reload.
- `0` no longer keeps the key in memory until the next reload. A key saved by an earlier session is deleted when sessions are off.
