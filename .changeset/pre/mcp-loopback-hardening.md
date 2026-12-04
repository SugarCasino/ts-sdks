---
'@sugarcasino/mcp': patch
---

Harden the local wallet bridges and launcher pages.

- Wallet bridges accept requests only for the `127.0.0.1` address they listen on; a login bridge rejects all requests after a successful login.
- The launcher page escapes `<` in the target URL so it cannot close its script element. It is removed once the opened page reaches the local server, or after 60 seconds, so a killed process leaves none behind.
- Bridge and session setup timeouts above 2147483647 ms are rejected instead of expiring almost immediately.
- `--max-body-bytes` and `SUGAR_MCP_BRIDGE_MAX_BODY_BYTES` are capped at 1048576 bytes.
- One process keeps at most 8 approval, login, logout and session setup pages open; extra requests fail with retry instructions.
- Finished approval statuses are dropped from memory after one hour. Pending and unconfirmed requests stay available.
- Wallet failure text also drops Unicode format characters such as bidirectional overrides.
- `sugar_login` and `sugar_logout` start `npx` from the home directory instead of the MCP client's working directory.
- The setup server rejects session wallet names over 80 characters with a 400 error.
- `clean` says it removed only the paired wallet credentials and kept session wallets, whose signing keys stay in the operating-system keychain.
