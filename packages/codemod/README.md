# `@sugarcasino/codemod`

Migrate JavaScript and TypeScript source between Sui SDK versions. Requires Node.js 24 or later.

## Usage

Once the npm beta is published, run the CLI from the project you want to migrate.

```bash
npx @sugarcasino/codemod@beta --list
npx @sugarcasino/codemod@beta sui-1-to-2 ./src --dry --print
```

Name the migration explicitly. `--dry` previews changes, `--print` shows the rewritten source, and omitting `--dry` applies the changes. Applying a migration requires a clean Git working tree, or a tracked and unchanged file for a single-file target, unless you pass `--allow-dirty`. Run `npx @sugarcasino/codemod@beta sui-1-to-2 --help` for all options.

The CLI runs the Codemod engine with Codemod telemetry disabled. The engine skips symbolic links inside a target directory, and the CLI refuses a single-file target that is a symbolic link. The CLI disables the repository `core.fsmonitor` during the Git check, but other repository configuration, such as filters, still runs as with any Git command. Only migrate repositories you trust.

## Sui migrations

- `sui-1-to-2` moves supported client exports, including JSON-RPC errors and types such as `BalanceChange`, `CoinStruct` and `SuiObjectRef`, to their v2 entry points. It updates named transaction command imports and GraphQL schema paths. It adds the network for an explicit endpoint helper when the option keys are unambiguous. Review diagnostics for escaped option keys, custom endpoints, mixed imports, legacy exports read by name (including string-literal brackets) or destructured from dynamic imports with plain or literal computed keys and namespace accesses such as `tx.Commands`. [Sui 2 migration guide](https://sdk.mystenlabs.com/sui/migrations/sui-2.0/sui)
- `sui-2-to-3` replaces fullnode URL helper calls for known network literals and renames decoded multisig fields such as `pk_map` to `pkMap` on direct property reads. Remaining JSON-RPC calls and legacy dApp Kit usage need manual migration. [Sui 3 migration guide](https://sdk.mystenlabs.com/sui/migrations/sui-3.0)

Review the CLI diagnostics even when the command succeeds. Upgrade `@mysten/sui` and its compatible peer dependencies separately, then run your application's typecheck and tests.
