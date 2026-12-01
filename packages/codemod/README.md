# @sugarcasino/codemod

Migrate JavaScript and TypeScript projects from `@mysten/sui` 2.x to 3.x. The CLI runs a local Codemod JSSG workflow and works in projects that use the Sui SDK independently of Sugar.

## Run a migration

After the first npm beta release, run these commands from the application you want to migrate.

```bash
npx @sugarcasino/codemod@beta --list
npx @sugarcasino/codemod@beta sui-2-to-3 ./src --dry --print
npx @sugarcasino/codemod@beta sui-2-to-3 ./src
```

Pass a file or directory. `--dry` previews the run. `--print` shows the transformed source of each changed file. `--allow-dirty` permits running in a Git working tree with outstanding changes.

## What changes

| Sui 2.x source                                  | Result                                         |
| ----------------------------------------------- | ---------------------------------------------- |
| `getJsonRpcFullnodeUrl('mainnet')`              | `'https://fullnode.mainnet.sui.io:443'`        |
| `bcs.MultiSig.parse(bytes).multisig_pk.pk_map`  | `bcs.MultiSig.parse(bytes).multisigPk.pkMap`   |
| `bcs.MultiSigPublicKey.fromBase64(data).pk_map` | `bcs.MultiSigPublicKey.fromBase64(data).pkMap` |

The URL rule recognizes mainnet, testnet, devnet and localnet. It removes a dedicated helper import once it has rewritten all its references. The BCS rule handles direct reads from `parse`, `fromBase64`, `fromHex` and `fromBase58`. Both rules resolve named and namespace ESM imports from the SDK, including local aliases.

The CLI reports file and line numbers for remaining JSON-RPC module imports and legacy dApp Kit imports. Choose a gRPC or GraphQL endpoint, port the affected calls and check their return shapes. Dynamic network selections, intermediate BCS variables and destructuring need manual review. A successful exit can include review messages.

Upgrade `@mysten/sui` and its compatible peer packages with your package manager, then run the application's typecheck and tests. The official guide covers the other breaking changes, including signature verification, pagination and transaction effects. [Mysten migration guide](https://sdk.mystenlabs.com/sui/migrations/sui-3.0)

## Develop locally

From the repository root, build and run the local CLI against an application.

```bash
pnpm --dir packages/codemod build
node packages/codemod/dist/bin.mjs sui-2-to-3 /path/to/app --dry --print
pnpm --dir packages/codemod test
pnpm --dir packages/codemod typecheck
```

The project was scaffolded with `npx codemod init` using the `ast-grep-js` template. To run the official workflow directly from the repository root, use the commands below. The package tests validate the workflow and run the JSSG input/expected fixtures. [Codemod OSS quickstart](https://docs.codemod.com/community/oss-quickstart)

```bash
pnpm --dir packages/codemod exec codemod workflow validate -w workflow.yaml
pnpm --dir packages/codemod exec codemod workflow run -w workflow.yaml -t /path/to/app --dry-run --param output=source
```
