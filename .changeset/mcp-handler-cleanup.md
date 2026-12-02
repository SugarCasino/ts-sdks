---
'@sugarcasino/mcp': patch
---

- Use the saved default network, set by the server `--network` option or the latest `login`, when a tool call omits `network`. Tool calls previously fell back to testnet regardless of the saved default.
- Report a missing `maxStake` for a session-wallet PvP Coinflip join as a tool error with structured `errors`, like other handler checks, instead of an input-validation error.
- Remove the `contextFileName` entry from `plugin/plugin.json`. It named an `AGENTS.md` file that the plugin never included.
