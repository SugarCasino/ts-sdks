---
'@sugarcasino/mcp': patch
---

Harden the local wallet bridges and launcher pages.

- Wallet bridges accept requests only for the `127.0.0.1` address they listen on, and a login bridge rejects every request after a successful login.
- The browser launcher page escapes `<` in the target URL so it cannot close its script element.
- Bridge and session wallet setup timeouts above 2147483647 ms are rejected instead of expiring almost immediately.
- Wallet failure text also drops Unicode format characters such as bidirectional overrides.
- `sugar_login` and `sugar_logout` start `npx` from the home directory instead of the MCP client's working directory.
- Finished approval statuses are kept for one hour, then dropped from memory. Pending and unconfirmed requests stay available.
- One process keeps at most 8 approval, login, logout and session wallet setup pages open at once. Extra requests fail with a message explaining how to retry.
- `--max-body-bytes` and `SUGAR_MCP_BRIDGE_MAX_BODY_BYTES` are limited to 1048576 bytes.
- The browser launcher page is removed once the opened page reaches the local server, or after 60 seconds, so a killed process does not leave it behind.
- Session wallet names longer than 80 characters are rejected by the setup server with a 400 error.
- `clean` now says that it removed only the paired wallet credentials and kept session wallets, whose signing keys stay in the operating-system keychain.
