---
'@sugarcasino/mcp': patch
---

Tighten paired-wallet execution checks.

- Keep paired execution status and receipt lookup on the originating network, including when polling an unconfirmed submission.
- Check the final transaction sender against the paired wallet before opening approval and describe the paired and session execution paths in tool discovery.
