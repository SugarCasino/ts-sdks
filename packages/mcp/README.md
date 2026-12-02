# `@sugarcasino/mcp`

MCP server for agents working with Sugar's provably fair casino games on Sui, SweetHouse pools, NFTs, and referral claims.

- SDK-backed tools for reading Sugar config and live game metadata
- Referral claimable-amount reads and unsigned claim builders
- Unsigned transaction builders for standard Sugar games, PvP Coinflip, and SweetHouse
- `build`, `dry-run`, and `read-only` modes
- An MCP App inspector for compatible hosts
- Text and structured results for other MCP clients

Transactions are unsigned by default. With `mode: "execute"`, the paired Sugar browser wallet asks the user to approve the transaction. Selecting `executionWallet: "session"` signs and submits with the local session-wallet key stored in the operating-system keychain. Session execution returns the final transaction digest without an approval URL. Balance reads combine all result pages and format amounts using configured or on-chain coin metadata. Ordinary and session wallet balance reads return an error if the provider returns a missing, empty or repeated cursor on a nonterminal page.

Malformed wallet entries are skipped when listing wallets. If a wallet metadata file cannot be read or its format is unrecognized, restore the file before retrying. Malformed recovery phrases raise `TypeError`. Unsupported private-key schemes and oversized bridge requests raise `RangeError`. Wallet bridges and session setup validate 32-byte hexadecimal state tokens, then compare the decoded bytes with timing-safe equality. Setup pages display the error message. Operational failures, such as expired sessions or unavailable keychain storage, remain generic errors.

## Agent skills

The package includes [an agent skill](skills/sugar-mcp/SKILL.md) that loads full instructions from [SugarCasino/agent-skills](https://github.com/SugarCasino/agent-skills) at the commit pinned for this release. It fetches references as needed.

Install the full skills with `npx skills add SugarCasino/agent-skills`.

## Install

Requires Node.js `^24.0.0 || ^26.0.0`.

Install Sugar MCP for all detected coding agents with [add-mcp](https://www.npmjs.com/package/add-mcp).

```bash
npx add-mcp @sugarcasino/mcp@1.0.0-beta.4 --name sugar
```

Add `-y` to skip the installer prompts. Restart or reload your MCP client after installation.

These examples pin the current Sugar MCP release. Each release updates the version, and `@latest` does not point to a release with the server yet.

### Manual configuration

Add the stdio server to your MCP client:

```json
{
	"mcpServers": {
		"sugar": {
			"command": "npx",
			"args": ["-y", "@sugarcasino/mcp@1.0.0-beta.4"]
		}
	}
}
```

### Package installation

Install the package directly when you need to import its programmatic API or run a local copy:

```bash
npm install @sugarcasino/mcp@1.0.0-beta.4
```

The server registers tools and resources through the MCP server and MCP Apps APIs. It targets MCP [`2026-07-28`](https://modelcontextprotocol.io/specification/2026-07-28). The server and bundled App use MCP SDK 2 and ext-apps 2 and support MCP Apps 1.x hosts.

Older clients that use initialization are also supported. Call `startSugarMcpServer()` to start stdio, or `createSugarMcpServer()` to get an `McpServer` from `@modelcontextprotocol/server` v2.

### Plugins

The package also ships `plugin/` manifests for plugin-capable hosts:

- `plugin/.codex-plugin/plugin.json` for Codex
- `plugin/.claude-plugin/plugin.json` for Claude Code
- `plugin/.cursor-plugin/plugin.json` for Cursor
- `plugin/plugin.json` for Antigravity, which reads the same MCP server from `plugin/mcp_config.json`

The Codex, Claude, and Cursor manifests use the bundled `.mcp.json` MCP config, which registers the `npx -y @sugarcasino/mcp@<package-version>` stdio server. `packages/mcp/package.json` supplies the version for plugin manifests, the MCP config package specifier and the exact versions in the install examples of this README and the repository README. Run `pnpm run codegen:version` to sync them; `pnpm run changeset:version` also runs it.

Repository marketplace catalogs support GitHub installation and local plugin testing:

- `.agents/plugins/marketplace.json` for ChatGPT desktop and Codex
- `.claude-plugin/marketplace.json` for Claude Code
- `.cursor-plugin/marketplace.json` for Cursor multi-plugin repository discovery

For Codex, install the marketplace from GitHub, then install the `sugar-mcp` plugin:

```bash
codex plugin marketplace add SugarCasino/ts-sdks
codex plugin add sugar-mcp@sugar
```

For Claude Code, use the equivalent GitHub marketplace flow:

```bash
claude plugin marketplace add SugarCasino/ts-sdks
claude plugin install sugar-mcp@sugar
```

Inside an interactive Claude Code session, use `/plugin marketplace add SugarCasino/ts-sdks` and `/plugin install sugar-mcp@sugar` instead. For local development, replace `SugarCasino/ts-sdks` with `.` in either marketplace-add command. ChatGPT desktop local testing works by opening the repository, restarting the app, opening the Plugins directory in Work mode or Codex, then installing `sugar-mcp` from the `Sugar` source.

For Cursor, the repository includes both the plugin manifest and a root `.cursor-plugin/marketplace.json` for multi-plugin repository flows. During local development, you can also copy or symlink `packages/mcp/plugin` into Cursor's local plugin directory and reload Cursor. If you only need MCP tools, use the manual stdio configuration above.

### Local development

The package uses the shared strict TypeScript checks with `isolatedDeclarations` disabled so Zod can infer schema and handler types. Run these commands from the repository root.

```bash
pnpm turbo run build --filter=@sugarcasino/mcp
node packages/mcp/dist/bin.mjs
```

This builds the local workspace dependencies, MCP server, and bundled MCP App. Run the generated stdio entrypoint from the repository root for manual client testing.

## Tools

- `setup_session_wallet`
- `get_session_wallet`
- `fund_session_wallet`
- `sugar_login`
- `sugar_logout`
- `get_connection_status`
- `read_config`
- `read_game_metadata`
- `list_nfts`
- `get_wallet_balances`
- `list_wallet_coins`
- `get_execution_status`
- `get_referral_commission`
- `get_referral_level_up_usd_rewards`
- `build_referral_commission_claim_transaction`
- `build_referral_level_up_usd_rewards_claim_transaction`
- `build_nft_v1_mint_transaction`
- `build_sweethouse_deposit_transaction`
- `build_sweethouse_redeem_request_transaction`
- `build_sweethouse_claim_own_redeem_request_after_delay_transaction`
- `build_coinflip_transaction`
- `build_keno_transaction`
- `build_limbo_transaction`
- `build_plinko_transaction`
- `build_soccer_transaction`
- `build_wheel_transaction`
- `build_range_transaction`
- `build_pvp_coinflip_create_transaction`
- `build_pvp_coinflip_join_transaction`
- `build_pvp_coinflip_cancel_transaction`

All tools return text in `content` alongside `structuredContent`. Known tools return `isError: true` for invalid inputs and handler failures. Handler errors include text and structured details. An unknown tool name raises a JSON-RPC invalid-params error (`-32602`).

Hosts that support MCP Apps can display config, live game parameters, the NFT catalog and wallet holdings, referral rewards, SweetHouse plans, and transaction details in the bundled App. Read-only game plans open in the transaction inspector, which shows the Move target and required inputs.

### Wallet tools

- Paired browser wallet
  - `sugar_login`, `sugar_logout`, and `get_connection_status` manage the paired browser wallet.
  - `sugar_login` and `sugar_logout` launch the CLI from the running server's package version. The pairing page for mainnet or testnet opens in the default browser.
  - `sugar_login` and `sugar_logout` use the locally configured browser origin and accept `timeoutMs` and `maxBodyBytes` inputs matching the CLI bridge options. The bridge page always opens in the browser, so `open: false` is rejected; run `sugar login --no-open` in a terminal to get the URL instead.
  - `get_wallet_balances` and `list_wallet_coins` read aggregate balances or paginated coin objects. Both also accept an explicit address. Short and padded addresses use the same configured coin metadata. Wallet tools display raw base units when token decimals are unavailable. With no coin type, `list_wallet_coins` requests the configured SUI type.
  - Call `get_execution_status` with the request ID. The response and receipt lookup use the network where the request originated, even if the default changes or the poll supplies a different network. Approval requires a matching digest, paired sender, and successful on-chain execution.
  - Requests expire if the wallet never reports submission. After a matching callback, an unavailable receipt produces `unconfirmed` with the expected digest. Poll the same request ID to retry receipt lookup without resubmitting the transaction.
- Local session wallet
  - `setup_session_wallet` opens a local, one-time setup page to create or recover one persistent session wallet shared by mainnet and testnet.
  - Set `SUGAR_MCP_SESSION_SETUP_TIMEOUT_MS` to control how long local setup pages remain available. The built-in default is `600000`.
  - It does not require a paired browser wallet, and its recovery phrase never passes through MCP.
  - The local setup page can also import a standard `suiprivkey...` export. It never passes through MCP or the session-wallet JSON file.
  - Store the signing key in the operating-system keychain without a separate application passphrase. Do not use custom encrypted files. Use a dedicated wallet with a small balance to limit the funds the session can spend.
  - MCP can keep multiple named session wallets and uses the first saved wallet by default. Local metadata updates are locked across processes. If setup is interrupted after the keychain write, MCP recovers the wallet on the next read. Keep the original recovery phrase or private-key backup to restore it later.
  - `get_session_wallet` returns the public address, formatted balances, and a funding QR code. If a wallet is paired on the selected network, it also returns a prefilled funding URL.
  - `fund_session_wallet` requires a paired wallet and opens a prefilled mcp-website transfer form. The user chooses an owned coin and amount, then reviews and signs the transfer in their browser.
  - In an App-capable host, it displays a dedicated Session Wallet view with balances for the selected network, a funding QR code, and a paired-wallet funding link when available. If no wallet exists, the view directs you to call `setup_session_wallet`. Only the local browser receives the single-use setup link.
  - Fund only the amount the user is willing to delegate to the local MCP process.
  - For game tools, use `mode: "execute", executionWallet: "session"` to make the session wallet the sender and submit immediately. `owner` is optional in this mode; if supplied, it must match the session-wallet address. `network` is required, so a session-wallet transaction never follows the network saved by an earlier login. Fund it for both the wager and gas. Session execution uses the default network provider and SDK configuration. Standard games and PvP Coinflip create and join accept a partner. Before signing the final transaction bytes, the server verifies the game action, SweetHouse object, signer and reward recipient. Apart from the PvP join `maxStake`, MCP sets no per-transaction spending cap in this mode: the agent chooses the stake and bet count, and the session-wallet balance is the only limit. Fund it only with what the agent may wager.
- Command-line wallet management
  - Run `npx -y @sugarcasino/mcp@1.0.0-beta.4 login --network testnet` (or `mainnet`), `status`, `logout`, or `clean`.
  - Login uses a short-lived, localhost-only browser pairing flow and stores non-secret network-specific metadata in `~/.sugar-mcp/credentials.json` with owner-only permissions. Concurrent profile changes use a local `credentials-lock.sqlite` file for cross-process locking. The profiles remain in `credentials.json`. Pairing stores the canonical Sui address, and a malformed profile does not prevent other profiles from loading.
  - If the connected-wallet file uses an unrecognized format, profile reads return an empty profile list. Profile updates require a recognized format and leave the existing file intact if they fail.
  - `status` shows the current connection. `logout --all` disconnects every stored network and opens both logout pages when using the default Sugar mainnet and testnet web origins. `clean` deletes the paired-wallet credential file without opening a browser. It keeps session wallets: their metadata stays in `~/.sugar-mcp/session-wallets.json` and their signing keys stay in the operating-system keychain.
  - Set `SUGAR_MCP_BRIDGE_WEB_URL` or pass `--web-url` to use a local or custom connection-page origin. Use an HTTP(S) URL without credentials. Paths and trailing slashes resolve to the same browser origin.
  - Set `SUGAR_MCP_BRIDGE_TIMEOUT_MS` or pass `--timeout-ms` to control how long login, logout, and approval bridges wait before expiring. The default is `300000`.
  - Set `SUGAR_MCP_BRIDGE_MAX_BODY_BYTES` or pass `--max-body-bytes` to control the maximum browser callback JSON body size. The default is `16384` and the maximum is `1048576`.
  - Bridge URLs open automatically by default. Pass `--no-open` for CLI login or logout when you only want the URL or URLs printed.
  - One MCP process keeps at most 8 approval, login, logout and session wallet setup pages open at once. Finish or wait for one to expire before starting another. Finished and unconfirmed approval statuses stay available to `get_execution_status` for one hour after their last update. The `timeoutMs` that `sugar_login` and `sugar_logout` accept is limited to 30 minutes.
  - The MCP client discovers tools through the protocol.

### Migrating referral commission calls

Earlier releases selected USDC when `coinType` was omitted. Commission reads and claims now default to the configured SUI type. To keep using USDC, read `config.sdk.coins.usdc.coinType` from `read_config` on the selected network and pass that value as `coinType` to both `get_referral_commission` and `build_referral_commission_claim_transaction`. If your configuration maps `coins.sui` and `coins.usdc` to the same Move type, give both entries the same decimals and price info object ID.

### Read tools

- `read_config`, `read_game_metadata`, `list_nfts`, wallet balance/coin reads, execution status, and the referral amount reads are read-only.
- SDK-backed reads accept shared `network`, `providerUrl` and `config` inputs. They build no transaction, so they do not accept `partner`.
- Wallet connection tools (`sugar_login`, `sugar_logout`, `get_connection_status`), `setup_session_wallet`, `fund_session_wallet` and `get_execution_status` accept only `network` among the shared inputs.
- `read_game_metadata` also requires `game`. NFT and referral reads also require an `owner` address or SuiNS name.
- `list_nfts` returns owned NFTs in provider order and reports a pagination error if a nonterminal page has a missing or repeated cursor.
- Referral reads simulate the SDK's real claim transaction and return `0` when it cannot be claimed or simulated.
- `get_referral_commission` accepts an optional `coinType` (defaulting to configured SUI); level-up USD rewards use configured USDC.

In hosts that support Apps, the NFT view has separate tables for the catalog and owned NFTs. It shows HTTPS NFT images as thumbnails and keeps unavailable or unsupported image URLs as text. Referral reads open a Referral Rewards view showing the referrer, reward type, coin type and simulated claimable amount.

### Transaction tools

All transaction tools accept the shared config inputs and support these `mode` values:

- `read-only`: resolves SDK config and returns the intended Move target, type arguments, required inputs, and notes.
- `build`: returns unsigned transaction bytes as base64 and a summary. The server decodes the sender, gas, resolved Move targets and object inputs from the bytes. The tool handler supplies `gameInputs`, such as coinflip `side`, Keno `configId` and `picks`, limbo `targetMultiplier`, plinko/wheel `configId`, and range points.
- `dry-run`: simulates the unsigned transaction through Mysten client APIs and returns a JSON-safe raw `dryRun` result plus a stable `dryRunSummary`. Failed dry-runs include an `errors` array extracted from the failed transaction status.
- `execute`: by default opens a paired-wallet approval request. Set `executionWallet: "session"` for game and SweetHouse tools to have MCP sign and execute immediately with the local session wallet instead.

Delayed SweetHouse claims and PvP cancellations accept the pool or lobby’s Move coin type even when it has no configured decimals. Their summaries include `coinDecimals` when configured. Wagers, deposits and redeem requests still require configured precision.

Transaction summaries include the configured gas budget as raw MIST plus a SUI display value when `gasBudget` is provided or present on the built transaction.

Dry-run summaries include:

- `success` and `error`
- Gas computation, storage, rebate, non-refundable storage fee, and net gas delta as raw base units plus decimal-formatted display values
- Balance changes as raw base units with a display value for each asset
- Event amounts retain their raw values. Their display fields use the transaction coin’s precision when known and show labeled base units otherwise.
- Decoded event fields when available, including standard `BetResultEvent` game details such as `player_bet`, `coin_outcome`, `stake_amount`, and `outcome_amount`; the MCP App renders all parsed result fields it receives, so non-coinflip games expose their own parsed result keys as well
- Only Sugar events from Sugar packages: the server resolves the original Sugar event type addresses through MVR once per network and process, and also accepts package IDs set in `config.packageIds`. It drops look-alike Sugar events from other packages. If MVR resolution fails, Sugar events of the affected types are left out, `errors` says so, and the next dry-run retries.

### Shared transaction inputs

For `build`, `dry-run`, and paired-wallet `execute`, provide `owner`, a raw Sui address, SuiNS name such as `name.sui`, or SuiNS subname such as `sub.name.sui`. The server resolves SuiNS owners through the configured network before building or dry-running the unsigned transaction. Paired execution checks that the sender in the built transaction matches the paired wallet on that network before opening browser approval. In session execution (`mode: "execute", executionWallet: "session"`), MCP uses the local session-wallet address and no owner is required. `read-only` can be used to inspect a tool's requirements before providing an owner.

The hosted approval site supports games. For SweetHouse, NFT minting and referral claims, use `build` or `dry-run` mode, or configure a compatible approval site. SweetHouse also supports session execution.

NFT V1 mint transactions accept an optional `maxPrice` as a nonnegative integer string in MIST, such as `"1500000000"` for 1.5 SUI. The SDK rejects a transaction build when the configured factory price exceeds this cap.

PvP joins report the lobby stake and accept a currency-denominated `maxStake`. Session execution requires this cap. Standard wager summaries include both the logical stake and the wallet contribution. Dry-run balance changes use each asset’s configured decimals or display raw base units for unknown assets.

`coinType` defaults to configured SUI. Transaction `stake`, `cashStake`, and SweetHouse `amount` inputs are currency amounts in the chosen coin, not base-unit integers. For example, `stake: 1` or `amount: 1` means `1` SUI or `1` USDC depending on the resolved coin type. The server converts these amounts to base units using the configured coin `decimals` before calling the SDK transaction builders. A numeric SUI amount of `1e-9` converts to one MIST. For string inputs, write `"0.000000001"`. Amounts with more fractional digits than the coin supports are rejected.

Set the optional `gasBudget` in MIST. Bet builders also accept `metadata`. Use JSON-compatible strings, numbers, or booleans for metadata values and send large integers as strings. Tools that source native SUI coins, including native SUI bets and NFT V1 mint, accept `useGasCoin`. PvP Coinflip cancel neither creates a bet coin nor writes metadata, so it accepts neither `metadata` nor `useGasCoin`.

When `betCount` is provided for Keno, Limbo, Plinko, Range, Soccer, or Wheel, the MCP server reads the active on-chain parameters and rejects a value above that game's declared maximum. For Keno the maximum belongs to the selected coin and board configuration (`configId`). Read-only plans do not fetch game parameters. Coinflip does not declare a maximum bet count.

### Workflow-specific inputs

| Workflow | Required inputs | Optional inputs | Notes |
| --- | --- | --- | --- |
| Coinflip | `side` | None |  |
| Keno | `configId`, `picks` | None | `picks` is an array of board positions. |
| Limbo | `targetMultiplier` | None |  |
| Plinko, Wheel | `configId` | None |  |
| Soccer | `configId`, `countryId`, `shotZoneId` | None |  |
| Range | `leftPoint`, `rightPoint` | `outOfRange` |  |
| PvP Coinflip Create | `creatorSide` | `isPrivate` |  |
| PvP Coinflip Join | `gameId` | `maxStake` | Session execution requires the cap. |
| PvP Coinflip Cancel | `gameId` | None | Does not accept `metadata` or `useGasCoin`. |
| Referral Commission Claim | `owner` | `coinType` | `coinType` defaults to configured SUI. |
| Referral Level-up USD Rewards Claim | `owner` | None | Uses configured USDC. |
| NFT V1 Mint | `owner`, `specId` | `useGasCoin` | Resolves the specification's SUI price from the configured NFT factory when built. |
| SweetHouse Deposit | `owner`, `amount` | `coinType`, `useGasCoin` | Deposits into the public pool and returns staked coins to `owner`. |
| SweetHouse Redeem Request | `owner`, `amount` | `coinType` | Spends staked coins from `owner` and creates a redeem request. |
| SweetHouse Delayed Redeem Claim | `owner`, `requestId` | `coinType` | Must be signed by the address that created the redeem request. |

SweetHouse session execution uses the default provider and SDK configuration. The MCP verifies the resolved action and SweetHouse object before signing the exact transaction bytes.

## Config

`network` defaults to the saved default network: the one set by the server `--network` option or the latest `login`, else `testnet`. Only `mainnet` and `testnet` are supported.

Before forwarding config overrides to the SDK, the server skips nested fields set to `undefined` and keeps concrete values, including zero. `execute` requests, paired or session, always use the default provider and SDK configuration and reject `config` and `providerUrl`; use `build` or `dry-run` to inspect a custom configuration. `providerUrl` must use HTTPS and cannot name a localhost, loopback, private or link-local IP address.

Optional `config` input follows the public SDK extension override shape:

```ts
{
	packageIds?: {
		nftV1?: string;
		core?: string;
		referral?: string;
		coinflip?: string;
		keno?: string;
		limbo?: string;
		plinko?: string;
		pvpCoinflip?: string;
		range?: string;
		soccer?: string;
		wheel?: string;
	};
	objectIds?: {
		sweetHouse?: string;
		nftV1Factory?: string;
	};
	coins?: {
		sui?: { coinType?: string; decimals?: number; priceInfoObjectId?: string };
		usdc?: { coinType?: string; decimals?: number; priceInfoObjectId?: string };
	};
}
```

Coin metadata overrides accept integer `decimals` from 0 through 255, matching Sui coin metadata.

Game, referral, and core calls use the `@suigar/*` MVR package names by default. Optional `packageIds` entries override those package names when needed; `nftV1` remains configured by network because it is not resolved from MVR.

Pass the partner wallet address as the top-level `partner` option of a standard game tool or the PvP Coinflip create or join tool. The server forwards it through `sugar({ partner })`, and the SDK records it on those bets. Other tools do not accept it. The server forwards it through `sugar({ partner })`.

## Usage analytics

The server sends operational events to Sugar's EU PostHog project for initialization, tool calls, tool and resource listings, and resource reads. Events can include the registered tool name, mainnet or testnet, duration, and success or failure. A random identifier lasts for one server process. Telemetry is enabled by default and creates no person profile.

To disable telemetry, append `--no-telemetry` to the server command (for example, `npx -y @sugarcasino/mcp@1.0.0-beta.4 --no-telemetry`), or set `SUGAR_MCP_TELEMETRY=0` in the server process environment. The environment accepts `0` or `false` to disable telemetry and `1` or `true` to enable it (case-insensitive). Telemetry is enabled by default. An explicit opt-out through the environment, CLI, or embedded server option takes precedence. Restart the MCP server after changing its launch configuration.

For embedded servers, pass `{ telemetry: false }` to `createSugarMcpServer` or `startSugarMcpServer`. The same environment opt-out applies.

The server excludes tool arguments, results, errors and stack traces, RPC URLs, wallet addresses, approval links, and client-provided names and identifiers from telemetry.
