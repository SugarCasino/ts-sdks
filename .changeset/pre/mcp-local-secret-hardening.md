---
'@sugarcasino/mcp': minor
---

Keep local secrets off command lines and reject risky overrides.

- Pairing, approval, logout and session-wallet setup pages open through an owner-only local launcher file, so pairing state and setup tokens stay off browser command lines.
- Every `execute` request, including paired-wallet approval, rejects `config` and `providerUrl` overrides; use `build` or `dry-run` to inspect a custom configuration. `providerUrl` must use HTTPS.
- Provider pagination stops at 100 pages per tool call, wallet coin metadata resolves in small batches, and on-chain coin symbols are shortened.
- Failure text reported through `get_execution_status` is bounded and flattened.
- Session setup rejects oversized forms, shows a fixed message for invalid private keys and clears the generated recovery phrase when it ends.
- `clean` states that it removes only the paired wallet credentials.
