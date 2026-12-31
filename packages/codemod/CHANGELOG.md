# @sugarcasino/codemod

## 0.1.0-beta.7

### Patch Changes

- [#173](https://github.com/SugarCasino/ts-sdks/pull/173) [`eab7d41`](https://github.com/SugarCasino/ts-sdks/commit/eab7d4188259dabd932e4be065cc4e4975510efd) - Formatting only, in a helper shared by the migrations.

- [#186](https://github.com/SugarCasino/ts-sdks/pull/186) [`fdb914d`](https://github.com/SugarCasino/ts-sdks/commit/fdb914d2742ebd8d782548115dbc9975d6dd7c8e) - Clean up the internals of the migrations, whose results are unchanged.

## 0.1.0-beta.6

### Patch Changes

- [#166](https://github.com/SugarCasino/ts-sdks/pull/166) [`b02486e`](https://github.com/SugarCasino/ts-sdks/commit/b02486eaf48f1e6919cc645061e44df5f2ad275c) - Pass the arguments of internal migration helpers as options objects, with no change to the CLI or the migrations.

- [#167](https://github.com/SugarCasino/ts-sdks/pull/167) [`93e77eb`](https://github.com/SugarCasino/ts-sdks/commit/93e77eb63d9b5e1889dcccb5f13d69348db9c124) - Correct the supported Node.js versions in the README.

## 0.1.0-beta.5

### Patch Changes

- [#152](https://github.com/SugarCasino/ts-sdks/pull/152) [`f5d5fc8`](https://github.com/SugarCasino/ts-sdks/commit/f5d5fc8ed63211effd421d42f736fd96c10a8f30) - The package homepage points to the codemod guide at https://sugar.win/docs/codemod.

## 0.1.0-beta.4

### Patch Changes

- [#150](https://github.com/SugarCasino/ts-sdks/pull/150) [`dabeff4`](https://github.com/SugarCasino/ts-sdks/commit/dabeff47bd26a2cb0f0a257e4e7e0231bcf8acc2) - The READMEs match the published packages: the SDK lists its play-session types and the `NftV1Factory` and `NftV1` decoders, and the codemod no longer waits for its beta.

## 0.1.0-beta.3

### Patch Changes

- [#146](https://github.com/SugarCasino/ts-sdks/pull/146) [`bd9da24`](https://github.com/SugarCasino/ts-sdks/commit/bd9da24741f28c493e5674ae51e2f2d11326e865) - Publish the migrations to the Codemod registry: the `sui-1-to-2` and `sui-2-to-3` workflows now pass the registry's package checks.

## 0.1.0-beta.2

### Patch Changes

- [#129](https://github.com/SugarCasino/ts-sdks/pull/129) [`ead1c08`](https://github.com/SugarCasino/ts-sdks/commit/ead1c08f5ac41f2aab46615c9520fc2484d9f2f9) - Run the migrations on Codemod 2.1.2, as TypeScript workflows.

  - Single files and directories both run through the migration workflow. The engine prints the progress, `--print` source and diagnostics on stderr.
  - A run ends with the total change counts, such as `Output: {"changes":{"transaction-commands":2}}`.
  - Migration results and diagnostics are unchanged.

- [#131](https://github.com/SugarCasino/ts-sdks/pull/131) [`abb097e`](https://github.com/SugarCasino/ts-sdks/commit/abb097eddbc06eb198a20343389a0d0644c59120) - Update the Codemod engine to 2.2.1. Running the workflows with the `codemod` CLI directly now requires `codemod` 2.2 or later.

## 0.1.0-beta.1

### Patch Changes

- [#110](https://github.com/SugarCasino/ts-sdks/pull/110) [`8d36c86`](https://github.com/SugarCasino/ts-sdks/commit/8d36c86e81813a5d48a833ce3fc6cc7103adabdd) - Internal reorganization of the helpers shared by the v1-to-v2 and v2-to-v3 migrations. Output is unchanged.

- [#112](https://github.com/SugarCasino/ts-sdks/pull/112) [`269b069`](https://github.com/SugarCasino/ts-sdks/commit/269b069308b06a3a1f115434136f123aad20d0af) - Formatting only: blank lines between top-level declarations and module constants at the top of their files.

## 0.1.0-beta.0

### Minor Changes

- [#86](https://github.com/SugarCasino/ts-sdks/pull/86) [`74e0981`](https://github.com/SugarCasino/ts-sdks/commit/74e09818e7cfc3b204dd300b596f6ed437fe5a5f) - Add the `sui-1-to-2` and `sui-2-to-3` migrations.

  - `sui-1-to-2` migrates legacy client imports and the experimental client exports kept by v2, including generated JSON-RPC types, explicit networks, named transaction command imports and GraphQL schemas. It reports escaped option keys that prevent network inference, legacy exports read directly or destructured from dynamic imports with literal keys, namespace accesses to the renamed `Commands` export, and the removed `Unsubscribe` and `SuiTransportSubscribeOptions` types.
  - The `sui-2-to-3` CLI migration updates Sui fullnode URLs and decoded multisig fields, with source previews and diagnostics for legacy transport imports and for decoded multisig values destructured or stored before their fields are read.
  - Both migrations treat local `const` function loaders as non-CommonJS `require` calls.
  - The npm CLI and the Codemod registry require an explicit migration identifier. Each npm CLI migration has its own help and requires a target path.
  - The Codemod engine runs with telemetry disabled. Dry runs skip the Git working tree check, which runs with the repository `core.fsmonitor` disabled. A single-file target is applied when Git tracks it without changes.

### Patch Changes

- [#107](https://github.com/SugarCasino/ts-sdks/pull/107) [`c5fa722`](https://github.com/SugarCasino/ts-sdks/commit/c5fa722cde12c55278ee080ba199e04d677969d0) - Harden target and file name handling.

  - Refuse a symbolic link as a single-file target: the Codemod engine would write through it to a file outside the repository whose Git state was never checked. Pass the file it points to.
  - The clean-file Git check reads file names literally, so an untracked or modified file named like a Git pathspec (for example `:(top)app.ts`) is no longer reported as clean.
  - `--print` output and migration warnings replace control characters in file names with `?`, so a crafted name cannot rewrite the terminal. The Codemod engine's own diff header still prints the raw name.
