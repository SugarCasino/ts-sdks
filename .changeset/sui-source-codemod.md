---
'@sugarcasino/codemod': minor
---

- Expose `@sugarcasino/codemod` as one CLI and registry package with individually selectable migrations.
- Add `sui-1-to-2` to migrate legacy client imports, explicit networks, transaction command imports and GraphQL schemas.
- Add the `sui-2-to-3` CLI migration for Sui fullnode URLs and decoded multisig fields, with source previews and diagnostics for legacy transport imports.
