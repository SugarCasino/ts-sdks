# @sugarcasino/codemod

## 0.1.0-beta.1

### Patch Changes

- [#110](https://github.com/SugarCasino/ts-sdks/pull/110) [`8d36c86`](https://github.com/SugarCasino/ts-sdks/commit/8d36c86e81813a5d48a833ce3fc6cc7103adabdd) - Internal reorganization of the helpers shared by the Sui SDK v1-to-v2 and v2-to-v3 migrations. The migrations produce the same output.

- [#112](https://github.com/SugarCasino/ts-sdks/pull/112) [`269b069`](https://github.com/SugarCasino/ts-sdks/commit/269b069308b06a3a1f115434136f123aad20d0af) - Adds blank lines between top-level declarations and moves module constants to the top of their files. Behavior is unchanged.

## 0.1.0-beta.0

### Minor Changes

- [#86](https://github.com/SugarCasino/ts-sdks/pull/86) [`74e0981`](https://github.com/SugarCasino/ts-sdks/commit/74e09818e7cfc3b204dd300b596f6ed437fe5a5f) - Add the `sui-1-to-2` and `sui-2-to-3` migrations.

  - Require an explicit migration identifier in the npm CLI and the Codemod registry. Each npm CLI migration provides command-specific help and requires a target path.
  - Add `sui-1-to-2` to migrate legacy client imports and the experimental client exports kept by v2, including generated JSON-RPC types, explicit networks, named transaction command imports and GraphQL schemas. Report escaped option keys that prevent network inference, legacy exports read directly or destructured from dynamic imports with literal keys, namespace accesses to the renamed `Commands` export and the removed `Unsubscribe` and `SuiTransportSubscribeOptions` types.
  - Run the Codemod engine with telemetry disabled, skip the Git working tree check for dry runs and disable the repository `core.fsmonitor` during that check. A single-file target is applied when Git tracks it without changes.
  - Add the `sui-2-to-3` CLI migration for Sui fullnode URLs and decoded multisig fields, with source previews and diagnostics for legacy transport imports and for decoded multisig values that are destructured or stored before their fields are read. Both migrations treat local `const` function loaders as non-CommonJS `require` calls.

### Patch Changes

- [#107](https://github.com/SugarCasino/ts-sdks/pull/107) [`c5fa722`](https://github.com/SugarCasino/ts-sdks/commit/c5fa722cde12c55278ee080ba199e04d677969d0) - Harden how targets and file names are handled.

  - A single-file target that is a symbolic link is refused. The Codemod engine writes through the link, which could change a file outside the repository whose Git state was never checked. Pass the file it points to instead.
  - The clean-file Git check treats the file name literally, so an untracked or modified file whose name looks like a Git pathspec (for example `:(top)app.ts`) is no longer reported as clean.
  - `--print` output and migration warnings replace control characters in file names with `?`, so a crafted file name cannot move the cursor or rewrite earlier terminal lines. The Codemod engine's own diff header still prints the name as is.
