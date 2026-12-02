# SDK agent instructions

`@sugarcasino/sdk` is an ESM-only TypeScript SDK for Sugar v2 on Sui.

See also the [workspace instructions](../../AGENTS.md).

## Package and build

`sui-ts-codegen generate` regenerates `packages/sdk/src/contracts/`. Keep these bindings in sync with the current Sugar packages and edit the generator inputs to change them. `tsdown` builds the SDK into `packages/sdk/dist/`.

```bash
# Regenerate contract bindings and build
pnpm --dir packages/sdk run build
# Build without regeneration
pnpm --dir packages/sdk run build:ci
# Regenerate bindings only
pnpm --dir packages/sdk run codegen
# Typecheck the test project separately
pnpm --dir packages/sdk exec tsc -p test/tsconfig.json
```

## Public API and implementation patterns

Read the client extension and affected transaction builder before changing behavior.

1. Integrate through `sugar()` on an existing `SuiGrpcClient` or another `ClientWithCoreApi` implementation.
2. Import the extension, client, and network and coin types from `@sugarcasino/sdk`. Use `@sugarcasino/sdk/games` for game types and choices, and `@sugarcasino/sdk/utils` for parsers, numeric helpers, and defaults. Reuse `SUGAR_COINS`, `SUPPORTED_SUI_NETWORKS`, `COIN_SIDES`, and `PVP_COINFLIP_ACTIONS` for validation and iteration. Downstream apps should import public constants and numeric helpers from `@sugarcasino/sdk/utils` instead of duplicating SDK defaults. Utility function behavior:
   - `toBigInt()` accepts `bigint`, finite numbers, strings parsed by native `BigInt()`, and booleans. It truncates numbers toward zero and throws `TypeError` for invalid inputs or `RangeError` for negative converted values.
   - `toU8()`, `toU16()`, and `toU32()` use `Number()` coercion and enforce the inclusive ranges `0..255`, `0..65535`, and `0..4294967295`. Blank strings, failed coercions, and non-finite results throw `TypeError`. Booleans, `null`, fractional results, and out-of-range results throw `RangeError`.
   - `parseCoinType()` throws `TypeError` when the first generic coin type cannot be parsed from the Move type string.
3. Keep all game flows typed through `CreateGameBetOptions`, action-specific PvP options, and normalized config helpers.

## Client architecture

### Layers

1. Public SDK API: `sugar()` and `SugarClient` from the package root, plus the public `games` and `utils` subpaths.
2. Client extension: `packages/sdk/src/client.ts` registers the extension on a `ClientWithCoreApi` and exposes serialization, BCS helpers, and transaction builders.
3. Transactions and contracts: `packages/sdk/src/transactions/` consumes network-resolved config, normalizes app-facing input, and invokes the generated Move wrappers in `packages/sdk/src/contracts/`.

| Layer                       | File                                 |
| --------------------------- | ------------------------------------ |
| Public entrypoint           | `packages/sdk/src/index.ts`          |
| Extension and client API    | `packages/sdk/src/client.ts`         |
| Standard game builders      | `packages/sdk/src/transactions/*.ts` |
| Generated contracts and BCS | `packages/sdk/src/contracts/**`      |
| Public utility exports      | `packages/sdk/src/utils/*.ts`        |
| Internal helper modules     | `packages/sdk/src/helpers/*.ts`      |

### Standard and PvP flows

Keep the two transaction families, their option shapes and their game rules separate. Do not route PvP Coinflip through the standard game builder. Raise `RangeError`s for unsupported game ids.

- Standard games use `client.sugar.tx.createGameBet({ game, ...options })` for `coinflip`, `keno`, `limbo`, `plinko`, `range`, `soccer`, and `wheel`.
- PvP games use dedicated per-game transaction properties, such as `client.sugar.tx.pvpCoinflip`, each with its own action builders.
- For unresolved PvP Coinflip lobbies, use `client.sugar.getPvPCoinflipGames(options?)`:
  - Omitting `limit` uses `DEFAULT_QUERY_LIMIT` (`50`), including when passing a cursor or abort signal.
  - Read lobby objects inline with `client.core.listDynamicFields()`. If that request fails and the signal is still active, retry the page without values and bulk-load the referenced objects with `client.core.getObjects()`.
  - Skip per-object fetch or parse failures by default; reject on them only when `throwOnError: true` is passed.
  - Return each parsed game with a derived `coin_type` string from the Move object type.
- When a product needs one live PvP Coinflip game object outside the registry list, use the exported generated helper `client.sugar.bcs.PvPCoinflipGame.get({ client, objectId })`.

### Config resolution

`packages/sdk/src/helpers/config.ts` normalizes config by:

- Resolving the network-scoped NFT V1 package id and optional MVR package overrides
- Normalizing the configured supported coin types for the active network
- Resolving price info object ids from the supported-coin mapping
- Throwing explicit errors when a required coin mapping is missing
- Providing the price info object id used by PvP Coinflip join

Unsupported network resolution and unsupported configured coin types are `RangeError` cases; document and test them that way. Invalid configuration or missing price-info object IDs throw `TypeError`. Operational failures retain `Error`. Keep generated error classes aligned with `@mysten/codegen`.

### Game parameters

`client.sugar.getGameParameters({ game, coinType, ...options })` requires a coin type. It reads the selected game's settings object from SweetHouse, then that coin's `Parameters<T>` object. It parses the result, converts Move float fields to JavaScript numbers (including nested Keno, Plinko and Wheel multipliers), and caches it for `cacheTtl`.

Standard game transactions must fail clearly if the chosen coin type has no required price info object configuration.

### Referral

- `client.sugar.tx.referral` uses `@suigar/referral` by default, or `packageIds.referral` when an override is configured.
- Use `client.sugar.view.referral` for simulated claimable amounts.

### NFT V1

- Use `packageIds.nftV1` and `objectIds.nftV1Factory` for lookups.
- Use `client.sugar.tx.nftV1.mint({ owner, specId })` to mint.
- Read the selected specification's SUI price from the configured factory when the transaction is built.

### Metadata and amounts

- Treat `stake` as the logical wager used in the Move call.
- Use `cashStake` only when the withdrawn balance should differ from the logical stake.
- Prefer `bigint` for all non-UI amount handling.
- Pass plain application values to supported bet transaction `metadata` and let the SDK encode them into byte arrays.
- The extension-level `partner` option must be a partner wallet address, not a label or slug.
- When partner attribution is required, configure `sugar({ partner: '<wallet-address>' })` once during extension setup instead of passing partner data through transaction metadata.

## TypeScript and tests

- The shared configuration disables `isolatedDeclarations` because the Move code generator does not emit compatible annotations.
- SDK-owned optional value options, including `config`, `partner`, `cacheTtl`, and transaction fields, accept explicit `undefined` (`field?: T | undefined`). Forward those values directly internally; use `optionalOptions` only for stricter external Sui or generated-binding APIs. Preserve the generic inference of the extension `name`. Do not widen nested config override values validated as concrete configuration.
- Keep tests in `packages/sdk/test/unit/`, grouped into `transactions/`, `helpers/`, and `utils/`, with client and public-export coverage alongside them.
- Run the additional test-project typecheck whenever SDK tests change; the main package typecheck excludes tests.
