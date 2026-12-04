---
'@sugarcasino/codemod': minor
---

Add the `sui-1-to-2` and `sui-2-to-3` migrations.

- `sui-1-to-2` migrates legacy client imports and the experimental client exports kept by v2, including generated JSON-RPC types, explicit networks, named transaction command imports and GraphQL schemas. It reports escaped option keys that prevent network inference, legacy exports read directly or destructured from dynamic imports with literal keys, namespace accesses to the renamed `Commands` export, and the removed `Unsubscribe` and `SuiTransportSubscribeOptions` types.
- The `sui-2-to-3` CLI migration updates Sui fullnode URLs and decoded multisig fields, with source previews and diagnostics for legacy transport imports and for decoded multisig values destructured or stored before their fields are read.
- Both migrations treat local `const` function loaders as non-CommonJS `require` calls.
- The npm CLI and the Codemod registry require an explicit migration identifier. Each npm CLI migration has its own help and requires a target path.
- The Codemod engine runs with telemetry disabled. Dry runs skip the Git working tree check, which runs with the repository `core.fsmonitor` disabled. A single-file target is applied when Git tracks it without changes.
