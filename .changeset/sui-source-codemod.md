---
'@sugarcasino/codemod': minor
---

- Require an explicit migration identifier when running `@sugarcasino/codemod` through the npm CLI or the Codemod registry.
- Add `sui-1-to-2` to migrate legacy client imports, explicit networks, transaction command imports and GraphQL schemas.
- Add the `sui-2-to-3` CLI migration for Sui fullnode URLs and decoded multisig fields, with source previews and diagnostics for legacy transport imports.
