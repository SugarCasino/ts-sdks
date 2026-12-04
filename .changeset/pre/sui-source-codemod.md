---
'@sugarcasino/codemod': minor
---

Add the `sui-1-to-2` and `sui-2-to-3` migrations.

- Require an explicit migration identifier in the npm CLI and the Codemod registry. Each npm CLI migration provides command-specific help and requires a target path.
- Add `sui-1-to-2` to migrate legacy client imports and the experimental client exports kept by v2, including generated JSON-RPC types, explicit networks, named transaction command imports and GraphQL schemas. Report escaped option keys that prevent network inference, legacy exports read directly or destructured from dynamic imports with literal keys, namespace accesses to the renamed `Commands` export and the removed `Unsubscribe` and `SuiTransportSubscribeOptions` types.
- Run the Codemod engine with telemetry disabled, skip the Git working tree check for dry runs and disable the repository `core.fsmonitor` during that check. A single-file target is applied when Git tracks it without changes.
- Add the `sui-2-to-3` CLI migration for Sui fullnode URLs and decoded multisig fields, with source previews and diagnostics for legacy transport imports and for decoded multisig values that are destructured or stored before their fields are read. Both migrations treat local `const` function loaders as non-CommonJS `require` calls.
