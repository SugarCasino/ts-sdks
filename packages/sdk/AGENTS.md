# SDK agent instructions

`@sugarcasino/sdk` is an ESM-only TypeScript SDK for Sugar v2 on Sui. The [workspace instructions](../../AGENTS.md) also apply.

## Commands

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

## Package structure

- `tsdown` builds the SDK into `dist/`.
- `sui-ts-codegen generate` regenerates the contract bindings in `src/contracts/`. Keep them in sync with the current Sugar packages, and change them by editing the generator inputs.

| Path                    | Contents                    |
| ----------------------- | --------------------------- |
| `src/index.ts`          | Public entrypoint           |
| `src/client.ts`         | Extension and client API    |
| `src/transactions/*.ts` | Standard game builders      |
| `src/contracts/**`      | Generated contracts and BCS |
| `src/utils/*.ts`        | Public utility exports      |
| `src/helpers/*.ts`      | Internal helper modules     |

## Public API

- Read the client extension and the affected transaction builder before changing behavior.
- Integrate through `sugar()` on an existing `SuiGrpcClient` or another `ClientWithCoreApi` implementation.
- Keep all game flows typed through `CreateGameBetOptions`, action-specific PvP options and normalized config helpers.

Public entrypoints:

| Entrypoint               | Exports                                                 |
| ------------------------ | ------------------------------------------------------- |
| `@sugarcasino/sdk`       | `sugar()`, `SugarClient`, network and coin types        |
| `@sugarcasino/sdk/games` | Game types and choices                                  |
| `@sugarcasino/sdk/utils` | Parsers, numeric helpers, defaults and public constants |

- Reuse `SUGAR_COINS`, `SUPPORTED_SUI_NETWORKS`, `COIN_SIDES` and `PVP_COINFLIP_ACTIONS` for validation and iteration.
- Downstream apps import public constants and numeric helpers from `@sugarcasino/sdk/utils` instead of duplicating SDK defaults.

## Utility function behavior

`toBigInt()`:

- Accepts `bigint`, finite numbers, strings parsed by native `BigInt()`, and booleans.
- Truncates numbers toward zero.
- Invalid input -> `TypeError`.
- Negative converted value -> `RangeError`.

`toU8()`, `toU16()`, `toU32()`:

- Use `Number()` coercion.
- Inclusive ranges: `toU8()` `0..255`, `toU16()` `0..65535`, `toU32()` `0..4294967295`.
- Blank string, failed coercion or non-finite result -> `TypeError`.
- Boolean, `null`, fractional result or out-of-range result -> `RangeError`.

`parseCoinType()`:

- First generic coin type cannot be parsed from the Move type string -> `TypeError`.

## Client architecture

Layers:

1. Public SDK API: `sugar()` and `SugarClient` from the package root, plus the public `games` and `utils` subpaths.
2. Client extension: `src/client.ts` registers the extension on a `ClientWithCoreApi` and exposes serialization, BCS helpers and transaction builders.
3. Transactions and contracts: `src/transactions/` consumes network-resolved config, normalizes app-facing input and invokes the generated Move wrappers in `src/contracts/`.

## Standard and PvP flows

- Keep the two transaction families, their option shapes and their game rules separate.
- Do not route PvP Coinflip through the standard game builder.
- Raise `RangeError` for unsupported game ids.
- Standard games use `client.sugar.tx.createGameBet({ game, ...options })` for `coinflip`, `keno`, `limbo`, `plinko`, `range`, `soccer` and `wheel`.
- PvP games use dedicated per-game transaction properties, such as `client.sugar.tx.pvpCoinflip`, each with its own action builders.
- To read one live PvP Coinflip game object outside the registry list, use the exported generated helper `client.sugar.bcs.PvPCoinflipGame.get({ client, objectId })`.

## Play sessions

- A session bet is a standard game bet with the `session` option, routed by the shared builder to the game's `play_with_session`. Do not add a second bet entry point.
- The play session package and the upgraded games are not on chain, so codegen cannot read them. Their calls and the `SessionTerms` BCS layout are hand-written in `src/helpers/play-session.ts` (`playSessionCall`, `SessionTerms`) and `play_with_session` (`src/transactions/shared.ts`). Once they are published, generate the calls with the other bindings and remove the hand-written ones.
- `PLAY_SESSION_GAME_ARGUMENT_TYPES` must match each game's `play_with_session` arguments between the round count and the metadata.
- Session bets send only their own metadata: the registry rejects every other key, and `partner` is pinned in the terms when the session opens.
- `SugarPlay` and `SessionTerms` keep the address of the package version that defined them (`packageIds.playSessionOriginal`); calls use the latest version (`packageIds.playSession`).

Unresolved PvP Coinflip lobbies: `client.sugar.getPvPCoinflipGames(options?)`.

- Omitted `limit` -> `DEFAULT_QUERY_LIMIT` (`50`), including when a cursor or abort signal is passed.
- Read lobby objects inline with `client.core.listDynamicFields()`.
- If that request fails and the signal is still active, retry the page without values and bulk-load the referenced objects with `client.core.getObjects()`.
- Skip per-object fetch or parse failures by default. Reject on them only when `throwOnError: true` is passed.
- Return each parsed game with a `coin_type` string derived from the Move object type.

## Config resolution

`src/helpers/config.ts` normalizes config:

- Resolves the network-scoped NFT V1 package id and optional MVR package overrides.
- Normalizes the configured supported coin types for the active network.
- Resolves price info object ids from the supported-coin mapping.
- Throws explicit errors when a required coin mapping is missing.
- Provides the price info object id used by PvP Coinflip join.

Error types (document and test them this way):

- Unsupported network resolution -> `RangeError`.
- Unsupported configured coin type -> `RangeError`.
- Invalid configuration -> `TypeError`.
- Missing price info object id -> `TypeError`.
- Operational failure -> `Error`.

Keep generated error classes aligned with `@mysten/codegen`.

## Game parameters

`client.sugar.getGameParameters({ game, coinType, ...options })`:

- Requires `coinType`.
- Reads the selected game's settings object from SweetHouse, then that coin's `Parameters<T>` object.
- Parses the result and converts Move float fields to JavaScript numbers, including nested Keno, Plinko and Wheel multipliers.
- Caches the result for `cacheTtl`.

Standard game transactions must fail clearly when the chosen coin type has no required price info object configuration.

## Referral

- `client.sugar.tx.referral` uses `@suigar/referral` by default, or `packageIds.referral` when an override is configured.
- Use `client.sugar.view.referral` for simulated claimable amounts.

## NFT V1

- Use `packageIds.nftV1` and `objectIds.nftV1Factory` for lookups.
- Mint with `client.sugar.tx.nftV1.mint({ owner, specId })`.
- Read the selected specification's SUI price from the configured factory when the transaction is built.

## Metadata and amounts

- Treat `stake` as the logical wager used in the Move call.
- Use `cashStake` only when the withdrawn balance should differ from the logical stake.
- Prefer `bigint` for all non-UI amount handling.
- Pass plain application values to supported bet transaction `metadata`. The SDK encodes them into byte arrays.
- Set the extension-level `partner` option to a partner wallet address, not a label or slug.
- When partner attribution is required, configure `sugar({ partner: '<wallet-address>' })` once during extension setup. Do not pass partner data through transaction metadata.

## TypeScript

- The shared configuration disables `isolatedDeclarations` because the Move code generator does not emit compatible annotations.
- SDK-owned optional value options, including `config`, `partner`, `cacheTtl` and transaction fields, accept explicit `undefined` (`field?: T | undefined`).
- Forward those values directly internally. Use `optionalOptions` only for stricter external Sui or generated-binding APIs.
- Preserve the generic inference of the extension `name`.
- Do not widen nested config override values validated as concrete configuration.

## Tests

- Keep tests in `test/unit/`, grouped into `transactions/`, `helpers/` and `utils/`, with client and public-export coverage alongside them.
- When SDK tests change, run the test-project typecheck (`pnpm --dir packages/sdk exec tsc -p test/tsconfig.json`). The main package typecheck excludes tests.
