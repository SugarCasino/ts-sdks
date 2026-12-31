---
'@sugarcasino/mcp': patch
---

Tool errors name a more specific error class, with the same messages.

- `config` or `providerUrl` where only the trusted configuration is allowed reports `TypeError`.
- A transaction sender other than the paired wallet reports `RangeError`.
