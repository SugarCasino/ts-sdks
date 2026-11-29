# @sugarcasino/sdk

## 1.0.0-beta.2

### Major Changes

- [#24](https://github.com/SugarCasino/ts-sdks/pull/24) [`2574674`](https://github.com/SugarCasino/ts-sdks/commit/25746741c58d9337f2f1aeb5120e59d73c45bf10) - Require `@mysten/sui@^3.0.1`. Upgrade any Mysten packages that share the application's Sui client or transaction builder to versions that support Sui SDK 3.

### Patch Changes

- [#24](https://github.com/SugarCasino/ts-sdks/pull/24) [`2574674`](https://github.com/SugarCasino/ts-sdks/commit/25746741c58d9337f2f1aeb5120e59d73c45bf10) - Read PvP Coinflip lobby games directly from registry dynamic-field values when available. Fall back to bulk object reads when the node cannot return page values.

## 0.1.0-beta.1

### Minor Changes

- [#17](https://github.com/SugarCasino/ts-sdks/pull/17) [`adef58b`](https://github.com/SugarCasino/ts-sdks/commit/adef58b0f0bcb11ee096e186cd3752f983e5acba) - Support optional maxPrice on NFT mints and maxStake on PvP joins to cap base-unit payments at build time.

### Patch Changes

- [#16](https://github.com/SugarCasino/ts-sdks/pull/16) [`fd06a01`](https://github.com/SugarCasino/ts-sdks/commit/fd06a01d1a8ff1919f9e3196899ee79dbcc69691) - Return independent configuration snapshots from getConfig().

- [#17](https://github.com/SugarCasino/ts-sdks/pull/17) [`adef58b`](https://github.com/SugarCasino/ts-sdks/commit/adef58b0f0bcb11ee096e186cd3752f983e5acba) - Reject fractional and unsafe numeric transaction amounts. Pass bigint for larger amounts.

## 0.1.0-beta.0

### Minor Changes

- [#2](https://github.com/SugarCasino/ts-sdks/pull/2) [`4cf7ebd`](https://github.com/SugarCasino/ts-sdks/commit/4cf7ebd680f475c36f11b0a5ae129d7b39e8a8f0) - Export `SUGAR_COINS` from `@sugarcasino/sdk` and `COIN_SIDES` and `PVP_COINFLIP_ACTIONS` from `@sugarcasino/sdk/games`. Derive `SugarCoin`, `CoinSide`, and `PvPCoinflipAction` from these readonly lists so validation and iteration use the same choices as the types.

  Represent game details for a union of games as a union of their detail shapes. Accept minimal event envelopes in the event parsers and reject unsupported game identifiers before decoding.

  Treat null and undefined object contents as missing. Preserve null-prototype registries and promise rejection behavior when validating optional inputs.

### Patch Changes

- [#3](https://github.com/SugarCasino/ts-sdks/pull/3) [`514628b`](https://github.com/SugarCasino/ts-sdks/commit/514628bb3fe99d53d2ea61e137133d6756076d1b) - Publish the SDK, MCP server, and Suifrens display library under the `@sugarcasino` npm scope. Update installations and imports to `@sugarcasino/sdk`, `@sugarcasino/mcp`, and `@sugarcasino/suifrens-display-system`, including their existing subpaths.

- [#5](https://github.com/SugarCasino/ts-sdks/pull/5) [`a03386f`](https://github.com/SugarCasino/ts-sdks/commit/a03386f61f9aa4821cd8c4e3cb0166aa03206b11) - Keep refreshed game parameters cached when an earlier concurrent read resolves or rejects.
