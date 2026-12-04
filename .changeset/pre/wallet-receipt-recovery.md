---
'@sugarcasino/mcp': minor
---

Recover wallet receipts and profile updates reliably.

- An unconfirmed wallet submission keeps its digest, and the execution status tool retries the receipt lookup.
- Concurrent wallet profile updates are preserved through locked atomic writes.
