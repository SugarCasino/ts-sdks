# SDK agent instructions

`@sugarcasino/sdk` is an ESM-only TypeScript SDK for Sugar v2 on Sui. The [workspace instructions](../../AGENTS.md) also apply.

## Commands

```bash
# Build from the committed bindings
pnpm --dir packages/sdk run build
# Regenerate bindings only
pnpm --dir packages/sdk run codegen
# Typecheck the sources, tests and configuration files
pnpm --dir packages/sdk run typecheck
```

## Package structure

- `tsdown` builds the SDK into `dist/`.
- `sui-ts-codegen generate` regenerates the contract bindings in `src/contracts/`. Keep them in sync with the current Sugar packages, and change them by editing the generator inputs.

| Path                    | Contents                    |
| ----------------------- | --------------------------- |
| `src/index.ts`          | Public entrypoint           |
| `src/client.ts`         | Extension and client API    |
| `src/transactions/*.ts` | Transaction builders        |
| `src/contracts/**`      | Generated contracts and BCS |
| `src/utils/*.ts`        | Public utility exports      |
| `src/helpers/*.ts`      | Internal helper modules     |

## Public API

- Read the client extension and the affected transaction builder before changing behavior.
- Integrate through `sugar()` on an existing `SuiGrpcClient` or another `ClientWithCoreApi` implementation.
- Keep all game flows typed through `CreateGameBetOptions`, action-specific PvP options and normalized config helpers.
- Reuse `SUGAR_COINS`, `SUPPORTED_SUI_NETWORKS`, `COIN_SIDES` and `PVP_COINFLIP_ACTIONS` for validation and iteration.
- Downstream apps import public constants and numeric helpers from `@sugarcasino/sdk/utils` instead of duplicating SDK defaults.

## Standard and PvP flows

- Keep the two transaction families, their option shapes and their game rules separate.
- Do not route PvP Coinflip through the standard game builder.
- Raise `RangeError` for unsupported game ids.
- Standard games use `client.sugar.tx.createGameBet({ game, ...options })` for `coinflip`, `keno`, `limbo`, `plinko`, `range`, `soccer` and `wheel`.
- PvP games use dedicated per-game transaction properties, such as `client.sugar.tx.pvpCoinflip`, each with its own action builders.
- To read one live PvP Coinflip game object outside the registry list, use the exported generated helper `client.sugar.bcs.PvPCoinflipGame.get({ client, objectId })`.

## Play sessions

- A session bet is a standard game bet with the `session` option, routed by the shared builder to the game's `play_with_session`. Do not add a second bet entry point.
- The play session package has no MVR name: codegen reads the testnet id in `src/configs/testnet/packages.ts`, and builders pass `packageIds.playSession` to the generated calls.
- Session bets send only their own metadata: the registry rejects every other key, and `partner` is pinned in the terms when the session opens.
- `resolvePlaySessionConfig` builds the `SugarPlay` and `SessionTerms` types from `packageIds.playSession`. That holds while the package is at version 1: after an upgrade, types keep the address of the version that defined them, so add that id before changing `playSession`, or existing sessions are no longer found.

## Config resolution

`src/helpers/config.ts` normalizes config:

- Resolves the network-scoped NFT V1 and play session package ids and optional MVR package overrides.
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

Standard game transactions must fail clearly when the chosen coin type has no required price info object configuration.

## TypeScript

- SDK-owned optional value options, including `config`, `partner`, `cacheTtl` and transaction fields, accept explicit `undefined` (`field?: T | undefined`).
- Forward those values directly internally. Use `optionalOptions` only for stricter external Sui or generated-binding APIs.
- Prefer `bigint` for all non-UI amount handling.
- Preserve the generic inference of the extension `name`.
- Do not widen nested config override values validated as concrete configuration.

## Tests

- Keep tests in `test/unit/`, grouped into `transactions/`, `helpers/` and `utils/`, with client and public-export coverage alongside them.
