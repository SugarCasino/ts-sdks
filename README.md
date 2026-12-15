# Sugar TypeScript SDKs

Build Sugar transactions on Sui with the TypeScript SDK or MCP server, and render Suifrens with the React display library.

## Documentation

- [Sugar SDK documentation](packages/sdk/README.md)
- [Sugar MCP documentation](packages/mcp/README.md)
- [Suifrens documentation](packages/suifrens-display-system/README.md)
- [Passkey wallet documentation](packages/passkey-wallet/README.md)
- [Sui TypeScript SDK documentation](https://sdk.mystenlabs.com/)

## Install the MCP server

Install Sugar MCP for all detected coding agents with [add-mcp](https://www.npmjs.com/package/add-mcp).

```bash
npx add-mcp @sugarcasino/mcp@1.0.0-beta.9 --name sugar
```

Add `-y` to skip the installer prompts. Restart or reload your MCP client after installation.

To configure an MCP client manually, use:

```json
{
	"mcpServers": {
		"sugar": {
			"command": "npx",
			"args": ["-y", "@sugarcasino/mcp@1.0.0-beta.9"]
		}
	}
}
```

These examples pin the current Sugar MCP release. Each release updates the version, and `@latest` does not point to a release with the server yet.

## Agent skills

The SDK, MCP server, passkey wallet and display library each include an entry under `skills/`: `sugar-sdk`, `sugar-mcp`, `passkey-wallet`, or `suifrens-display-system`. Compatible agents discover these entries and fetch the full instructions and references from the `SugarCasino/agent-skills` repository. `pnpm run changeset:version` pins the entry URLs to the current `SugarCasino/agent-skills` commit, so each release points at fixed skill content. Packing the entries needs no install hook or network access.

The MCP skill explains how to install and configure `@sugarcasino/mcp`, read Sugar config, game metadata, NFTs and claimable referral amounts, build and simulate unsigned transactions, including SweetHouse transactions, and execute them through a paired browser wallet or a local session wallet.

Install all Sugar skills with:

```bash
npx skills add SugarCasino/agent-skills --global --yes
```

Install only the MCP skill with:

```bash
npx skills add SugarCasino/agent-skills --skill sugar-mcp --global --yes
```

## Packages

The npm scope is `@sugarcasino`. Use it for package installation and all public imports, including subpaths. The client extension remains `sugar()` and `client.sugar`.

- [`@sugarcasino/codemod`](packages/codemod/README.md) migrates application source between Sui SDK versions. After the beta is published, run `npx @sugarcasino/codemod@beta --list` to see the available migrations.
- [`@sugarcasino/sdk`](packages/sdk/README.md) in `packages/sdk`: ESM-only TypeScript SDK for transactions involving Sugar's provably fair casino games on Sui, SweetHouse, NFTs and referrals.
- [`@sugarcasino/mcp`](packages/mcp/README.md) in `packages/mcp`: MCP stdio server and MCP App for reading Sugar config, game metadata, NFTs, and referral claim amounts, plus building, simulating, and executing Sugar and SweetHouse transactions through the SDK.
- [`@sugarcasino/passkey-wallet`](packages/passkey-wallet/README.md) in `packages/passkey-wallet`: Wallet Standard wallet whose account is a native Sui passkey: the passkey signs every transaction, and a synced passkey opens the same wallet on every device.
- [`@sugarcasino/suifrens-display-system`](packages/suifrens-display-system/README.md) in `packages/suifrens-display-system`: React components for rendering Suifrens.

## Development

Run these commands from the repository root. Use `turbo` when a task needs generated files or build output, since it runs the prerequisite tasks first.

### Setup

Use the Node.js version in [`.node-version`](.node-version), which GitHub Actions also reads through the shared pnpm setup action.

```bash
pnpm install
```

Dependency install scripts are disabled by default in `pnpm-workspace.yaml`. Review any new dependency's install or build script before approving it with `pnpm approve-builds`. Transitive dependencies cannot resolve untrusted git or tarball URLs.

### Building

```bash
pnpm run build
# or
pnpm turbo run build
```

### Unit tests

```bash
pnpm run test
# or
pnpm turbo run test
```

### Type checking

Workspace packages inherit the strict checks in `tsconfig.shared.json`. It disables `isolatedDeclarations` because generated SDK bindings lack the required annotations and MCP relies on Zod to infer schema and handler types. SDK and MCP keep the other shared strict checks.

```bash
pnpm run typecheck
# or
pnpm turbo run typecheck
```

### Linting

Oxlint lints and Oxfmt formats. `lint:fix` applies automatic fixes.

```bash
pnpm run lint
pnpm run lint:fix
```

To run Oxlint and Oxfmt individually:

```bash
pnpm run oxlint
pnpm run oxfmt
pnpm run oxlint:fix
pnpm run oxfmt:fix
```
