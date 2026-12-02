---
'@sugarcasino/codemod': minor
---

- Require an explicit migration identifier in the npm CLI and the Codemod registry. Each npm CLI migration provides command-specific help and requires a target path.
- Add `sui-1-to-2` to migrate legacy client imports, including generated JSON-RPC types, explicit networks, named transaction command imports and GraphQL schemas. Report escaped option keys that prevent network inference, legacy exports read directly or destructured from dynamic imports with literal keys and namespace accesses to the renamed `Commands` export.
- Run the Codemod engine with telemetry disabled, skip the Git working tree check for dry runs, disable the repository `core.fsmonitor` during that check and refuse directory targets with symlinks that point outside them.
- Add the `sui-2-to-3` CLI migration for Sui fullnode URLs and decoded multisig fields, with source previews and diagnostics for legacy transport imports. Both migrations recognize directly called local function loaders declared with `var`.
