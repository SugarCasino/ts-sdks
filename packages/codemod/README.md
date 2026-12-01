# @sugarcasino/codemod

The pnpm workspace, npm CLI and Codemod registry share the package name `@sugarcasino/codemod`. Every migration run requires an explicit migration identifier. Pass the identifier followed by the file or directory to update.

## Run from the workspace

From the repository root, preview the migration for the Sui version your application currently uses.

```bash
pnpm codemod --list
pnpm codemod sui-1-to-2 ./my-app/src --dry --print
pnpm codemod sui-2-to-3 ./my-app/src --dry --print
```

The root command runs directly from source after `pnpm install`. Run `pnpm codemod --help` to list the commands, or `pnpm codemod sui-1-to-2 --help` for help with a migration. Omit `--dry` to apply the selected migration. `--print` displays the updated source for each changed file. `--allow-dirty` permits running in a Git working tree with outstanding changes. For a path starting with a dash, put the options before `--`, as in `pnpm codemod sui-1-to-2 --dry -- -example.ts`.

After the npm beta release, the same arguments work from another project through `npx`.

```bash
npx @sugarcasino/codemod@beta sui-1-to-2 ./src --dry --print
```

## Sui 1.x to 2.x

- Moves supported named JSON-RPC imports and re-exports from `@mysten/sui/client` to `@mysten/sui/jsonRpc`. For example, `SuiClient` becomes `SuiJsonRpcClient`. The codemod preserves local and exported names using aliases so existing JSON-RPC calls keep their method names and return shapes.
- Adds the required `network` to a client constructor when its `url` is a direct call to the SDK fullnode helper with a literal network. For custom endpoints, dynamic network names and spread options, the CLI reports the file and line to review.
- Moves the documented experimental base client, core client and client types to their stable names, updates named `Commands` imports to `TransactionCommands`, and redirects the three documented versioned GraphQL schema paths to `@mysten/sui/graphql/schema`.
- Reports mixed or unsupported legacy client imports, the named packages plugin, `ObjectBcs` and CommonJS SDK imports for review. Upgrade the dependency separately and run the application's typecheck and tests. A switch to gRPC, changes to serialized BCS data, and changes to transaction execution results require application-specific decisions. [Mysten Sui 2 migration guide](https://sdk.mystenlabs.com/sui/migrations/sui-2.0/sui)

## Sui 2.x to 3.x

| Sui 2.x source                                  | Result                                         |
| ----------------------------------------------- | ---------------------------------------------- |
| `getJsonRpcFullnodeUrl('mainnet')`              | `'https://fullnode.mainnet.sui.io:443'`        |
| `bcs.MultiSig.parse(bytes).multisig_pk.pk_map`  | `bcs.MultiSig.parse(bytes).multisigPk.pkMap`   |
| `bcs.MultiSigPublicKey.fromBase64(data).pk_map` | `bcs.MultiSigPublicKey.fromBase64(data).pkMap` |

The URL rule recognizes mainnet, testnet, devnet and localnet. It removes a dedicated helper import once it has rewritten all its references. The BCS rule handles direct reads from `parse`, `fromBase64`, `fromHex` and `fromBase58`. Both rules resolve named and namespace ESM imports, including local aliases.

The CLI reports remaining JSON-RPC and legacy dApp Kit imports. Choose a gRPC or GraphQL endpoint, port the affected calls and check their return shapes. Dynamic network selections, intermediate BCS variables and destructuring need manual review. A successful exit can include review messages. Upgrade `@mysten/sui` and its compatible peer packages with your package manager. [Mysten Sui 3 migration guide](https://sdk.mystenlabs.com/sui/migrations/sui-3.0)

## Develop a migration

Each migration has a `workflow.yaml` and a JSSG `transform.ts` in `migrations/<family>/<migration>/`. The `codemods` entries in `package.json` map public identifiers to these directories. Add a future SDK or Suifrens migration under its own family when its transformation is available. Register its identifier, add input/expected cases in `tests/fixtures/<identifier>/`, and regenerate the native manifest. Changesets runs the same generator on release so the package name, version and available workflows stay aligned.

```bash
pnpm --filter @sugarcasino/codemod run codegen:version
pnpm --filter @sugarcasino/codemod test
pnpm --filter @sugarcasino/codemod typecheck
pnpm --filter @sugarcasino/codemod build
```

The package uses the official `ast-grep-js` scaffold. To run a named workflow with the native Codemod CLI, use an absolute target path with the filtered pnpm command. [Codemod OSS quickstart](https://docs.codemod.com/community/oss-quickstart)

```bash
pnpm --filter @sugarcasino/codemod exec codemod workflow run -w . --workflow-name sui-1-to-2 -t /path/to/app --dry-run --param output=source
```
