---
'@sugarcasino/mcp': patch
---

- Use the saved default network, set by the server `--network` option or the latest `login`, when a tool call omits `network`. Tool calls previously fell back to testnet regardless of the saved default.
