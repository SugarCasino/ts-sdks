---
'@sugarcasino/mcp': patch
---

Tighten paired-wallet execution.

- Status and receipt lookups, including polling an unconfirmed submission, stay on the originating network.
- Check the final transaction sender against the paired wallet before opening approval.
- Tool discovery describes the paired and session execution paths.
