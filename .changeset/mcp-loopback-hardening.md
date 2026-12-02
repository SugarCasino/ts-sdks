---
'@sugarcasino/mcp': patch
---

- Wallet bridges accept requests only for the `127.0.0.1` address they listen on, and a login bridge rejects every request after a successful login.
- The browser launcher page escapes `<` in the target URL so it cannot close its script element.
- Bridge and session wallet setup timeouts above 2147483647 ms are rejected instead of expiring almost immediately.
- Wallet failure text also drops Unicode format characters such as bidirectional overrides.
- `sugar_login` and `sugar_logout` start `npx` from the home directory instead of the MCP client's working directory.
