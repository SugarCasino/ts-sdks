# @sugarcasino/mcp

## 0.0.1-beta.2

### Patch Changes

- [#24](https://github.com/SugarCasino/ts-sdks/pull/24) [`2574674`](https://github.com/SugarCasino/ts-sdks/commit/25746741c58d9337f2f1aeb5120e59d73c45bf10) - Upgrade to Sui SDK 3 and use the sender from the on-chain receipt to confirm browser wallet execution without requesting the full transaction data.
- Updated dependencies [[`2574674`](https://github.com/SugarCasino/ts-sdks/commit/25746741c58d9337f2f1aeb5120e59d73c45bf10), [`2574674`](https://github.com/SugarCasino/ts-sdks/commit/25746741c58d9337f2f1aeb5120e59d73c45bf10)]:
  - @sugarcasino/sdk@1.0.0-beta.2

## 0.0.1-beta.1

### Patch Changes

- [#15](https://github.com/SugarCasino/ts-sdks/pull/15) [`9aecdf1`](https://github.com/SugarCasino/ts-sdks/commit/9aecdf106e43595577f386e1eb017babd7ec6052) - Report unsupported connected-wallet actions before building a transaction for the hosted approval site.

- [#22](https://github.com/SugarCasino/ts-sdks/pull/22) [`31d1ef3`](https://github.com/SugarCasino/ts-sdks/commit/31d1ef339e0131fafb9bf6c941cafedda306a376) - Share the default network definition across CLI login, tool schemas, and wallet credentials.

- [#20](https://github.com/SugarCasino/ts-sdks/pull/20) [`053a914`](https://github.com/SugarCasino/ts-sdks/commit/053a91442864f1507bdffe4ef3c57b94d7084b9c) - Start transaction error messages with a capital letter and quote literal execution modes.

- [#15](https://github.com/SugarCasino/ts-sdks/pull/15) [`9aecdf1`](https://github.com/SugarCasino/ts-sdks/commit/9aecdf106e43595577f386e1eb017babd7ec6052) - Verify the requested transaction digest, sender and on-chain result before reporting connected-wallet execution as approved.

- [#21](https://github.com/SugarCasino/ts-sdks/pull/21) [`395707c`](https://github.com/SugarCasino/ts-sdks/commit/395707ceae186958dadf21c0f5336cb51f458f3b) - Use the same hosted origin definitions for wallet URL defaults and approval checks.

- [#15](https://github.com/SugarCasino/ts-sdks/pull/15) [`9aecdf1`](https://github.com/SugarCasino/ts-sdks/commit/9aecdf106e43595577f386e1eb017babd7ec6052) - Use the locally configured browser origin for wallet pairing and advertise login and logout as state-changing tools.

- [#13](https://github.com/SugarCasino/ts-sdks/pull/13) [`22b6b08`](https://github.com/SugarCasino/ts-sdks/commit/22b6b08616a1e8851ade868f56eac530eff52140) - Validate the resolved game action and reward recipient and sign the exact verified bytes using the default provider.

- [#12](https://github.com/SugarCasino/ts-sdks/pull/12) [`bfef27f`](https://github.com/SugarCasino/ts-sdks/commit/bfef27fdd9e36ff7aeb087c3ce353e9a54b7e4fb) - Open wallet setup directly in the local browser, require one-time authorization for setup, and make wallet lookup read-only.

- [#22](https://github.com/SugarCasino/ts-sdks/pull/22) [`31d1ef3`](https://github.com/SugarCasino/ts-sdks/commit/31d1ef339e0131fafb9bf6c941cafedda306a376) - Share tool names across MCP registration, configuration results, and inspector guidance.

- [#13](https://github.com/SugarCasino/ts-sdks/pull/13) [`22b6b08`](https://github.com/SugarCasino/ts-sdks/commit/22b6b08616a1e8851ade868f56eac530eff52140) - Restrict SweetHouse session signing to the selected action on the official package and SweetHouse object.

- [#19](https://github.com/SugarCasino/ts-sdks/pull/19) [`750c1cd`](https://github.com/SugarCasino/ts-sdks/commit/750c1cd7fa05a90c627e3350dca26750c6757405) - Update dependencies.
- Updated dependencies [[`fd06a01`](https://github.com/SugarCasino/ts-sdks/commit/fd06a01d1a8ff1919f9e3196899ee79dbcc69691), [`adef58b`](https://github.com/SugarCasino/ts-sdks/commit/adef58b0f0bcb11ee096e186cd3752f983e5acba), [`adef58b`](https://github.com/SugarCasino/ts-sdks/commit/adef58b0f0bcb11ee096e186cd3752f983e5acba)]:
  - @sugarcasino/sdk@0.1.0-beta.1

## 0.0.1-beta.0

### Patch Changes

- [#5](https://github.com/SugarCasino/ts-sdks/pull/5) [`a03386f`](https://github.com/SugarCasino/ts-sdks/commit/a03386f61f9aa4821cd8c4e3cb0166aa03206b11) - Decode supported binary simulation events once when preparing dry-run summaries.

- [#3](https://github.com/SugarCasino/ts-sdks/pull/3) [`514628b`](https://github.com/SugarCasino/ts-sdks/commit/514628bb3fe99d53d2ea61e137133d6756076d1b) - Publish the SDK, MCP server, and Suifrens display library under the `@sugarcasino` npm scope. Update installations and imports to `@sugarcasino/sdk`, `@sugarcasino/mcp`, and `@sugarcasino/suifrens-display-system`, including their existing subpaths.

- [#2](https://github.com/SugarCasino/ts-sdks/pull/2) [`4cf7ebd`](https://github.com/SugarCasino/ts-sdks/commit/4cf7ebd680f475c36f11b0a5ae129d7b39e8a8f0) - Validate saved session-wallet metadata and browser callback payloads before using them, ignoring malformed wallet entries. Keep tool schemas and handler types aligned, and validate network and coin-side inputs against the SDK's supported choices. Invalid coin-side errors identify the field and its allowed values.

  Handle rejected local HTTP request handlers without unhandled promises. Use nullish checks for absent inputs while preserving JSON null values and promise rejection behavior in tools.

- Updated dependencies [[`4cf7ebd`](https://github.com/SugarCasino/ts-sdks/commit/4cf7ebd680f475c36f11b0a5ae129d7b39e8a8f0), [`514628b`](https://github.com/SugarCasino/ts-sdks/commit/514628bb3fe99d53d2ea61e137133d6756076d1b), [`a03386f`](https://github.com/SugarCasino/ts-sdks/commit/a03386f61f9aa4821cd8c4e3cb0166aa03206b11)]:
  - @sugarcasino/sdk@0.1.0-beta.0
