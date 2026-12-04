---
'@sugarcasino/mcp': minor
---

Keep local secrets off command lines and reject risky overrides.

- Open wallet pairing, approval, logout and session-wallet setup pages through an owner-only local launcher file, so pairing state and setup tokens no longer appear on browser launcher command lines.
- Reject `config` and `providerUrl` overrides for every `execute` request, including paired-wallet approval. Use `build` or `dry-run` to inspect a custom configuration. `providerUrl` must use HTTPS.
- Limit provider pagination to 100 pages per tool call, resolve wallet coin metadata in small batches, and shorten on-chain coin symbols returned to the client.
- Bound and flatten the failure text that the approval page reports through `get_execution_status`.
- Reject oversized session setup forms, show a fixed message for invalid private keys, and clear the generated recovery phrase when setup ends.
- Clarify that `clean` removes only the paired wallet credentials.
