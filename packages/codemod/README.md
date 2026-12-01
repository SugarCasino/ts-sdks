# `@sugarcasino/codemod`

Migrate JavaScript and TypeScript source between Sui SDK versions. Requires Node.js 24 or later.

## Usage

From the workspace root after `pnpm install`, list the migrations and preview one against a file or directory.

```bash
pnpm codemod --list
pnpm codemod sui-1-to-2 ./my-app/src --dry --print
```

Choose the migration explicitly. `--dry` previews changes and `--print` shows the rewritten source. Omit `--dry` to apply the changes. Run `pnpm codemod sui-1-to-2 --help` for all options.

Once the npm beta is published, the same arguments work from another project.

```bash
npx @sugarcasino/codemod@beta sui-2-to-3 ./src --dry --print
```

## Sui migrations

- `sui-1-to-2` moves supported client exports, including JSON-RPC errors and types such as `BalanceChange`, `CoinStruct` and `SuiObjectRef`, to their v2 entry points. It updates named transaction command imports and GraphQL schema paths. It adds the network for an explicit endpoint helper when the option keys are unambiguous. Review diagnostics for escaped option keys, custom endpoints, mixed imports, legacy exports read by name (including string-literal brackets) or destructured from dynamic imports and namespace accesses such as `tx.Commands`. [Sui 2 migration guide](https://sdk.mystenlabs.com/sui/migrations/sui-2.0/sui)
- `sui-2-to-3` replaces fullnode URL helper calls for known network literals and renames decoded multisig fields such as `pk_map` to `pkMap` on direct property reads. Remaining JSON-RPC calls and legacy dApp Kit usage need manual migration. [Sui 3 migration guide](https://sdk.mystenlabs.com/sui/migrations/sui-3.0)

Review the CLI diagnostics even when the command succeeds. Upgrade `@mysten/sui` and its compatible peer dependencies separately, then run your application's typecheck and tests.
