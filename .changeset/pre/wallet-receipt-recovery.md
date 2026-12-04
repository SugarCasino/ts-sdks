---
'@sugarcasino/mcp': minor
---

Recover wallet receipts and profile updates more reliably.

- Retain the digest of an unconfirmed wallet submission and retry receipt lookup through the execution status tool.
- Preserve concurrent wallet profile updates using locked atomic writes.
