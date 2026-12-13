# `@sugarcasino/mcp`

MCP server for agents working with Sugar's provably fair casino games on Sui, SweetHouse pools, NFTs, and referral claims. It provides:

- SDK-backed tools for reading Sugar config and live game metadata
- Referral claimable-amount reads and unsigned claim builders
- Unsigned transaction builders for standard Sugar games, PvP Coinflip, and SweetHouse
- `build`, `dry-run`, and `read-only` modes
- An MCP App inspector for compatible hosts
- Text and structured results for other MCP clients

Transactions are unsigned unless you use `mode: "execute"`, which asks the user to approve in the paired Sugar browser wallet. With `executionWallet: "session"`, the server signs and submits with the local session-wallet key stored in the operating-system keychain and returns the final transaction digest without an approval URL. With `executionWallet: "play-session"`, a local play session key signs standard game bets that stake from the paired wallet, within a stake limit and an expiry that wallet approved once.

## Installation

Requires Node.js `^24.0.0 || ^26.0.0`.

Install Sugar MCP for all detected coding agents with [add-mcp](https://www.npmjs.com/package/add-mcp):

```bash
npx add-mcp @sugarcasino/mcp@1.0.0-beta.7 --name sugar
```

Add `-y` to skip the installer prompts, then restart or reload your MCP client.

The examples pin the current release, and each release updates the version. `@latest` does not yet point to a release with the server.

### Manual configuration

Add the stdio server to your MCP client:

```json
{
	"mcpServers": {
		"sugar": {
			"command": "npx",
			"args": ["-y", "@sugarcasino/mcp@1.0.0-beta.7"]
		}
	}
}
```

### Package installation

Install the package directly to import its programmatic API or run a local copy:

```bash
npm install @sugarcasino/mcp@1.0.0-beta.7
```

The server registers tools and resources through the MCP server and MCP Apps APIs and targets MCP [`2026-07-28`](https://modelcontextprotocol.io/specification/2026-07-28). The server and bundled App use MCP SDK 2 and ext-apps 2 and support MCP Apps 1.x hosts. Older clients that use initialization are also supported.

Call `startSugarMcpServer()` to start stdio, or `createSugarMcpServer()` to get an `McpServer` from `@modelcontextprotocol/server` v2.

### Plugins

The package ships `plugin/` manifests for plugin-capable hosts:

- `plugin/.codex-plugin/plugin.json` for Codex
- `plugin/.claude-plugin/plugin.json` for Claude Code
- `plugin/.cursor-plugin/plugin.json` for Cursor
- `plugin/plugin.json` for Antigravity, which reads the same MCP server from `plugin/mcp_config.json`

The Codex, Claude, and Cursor manifests use the bundled `.mcp.json`, which registers the `npx -y @sugarcasino/mcp@<package-version>` stdio server. `packages/mcp/package.json` supplies the version for the plugin manifests, that package specifier and the exact versions in the install examples of this README and the repository README. Run `pnpm run codegen:version` to sync them; `pnpm run changeset:version` also runs it.

Repository marketplace catalogs support GitHub installation and local plugin testing:

- `.agents/plugins/marketplace.json` for ChatGPT desktop and Codex
- `.claude-plugin/marketplace.json` for Claude Code
- `.cursor-plugin/marketplace.json` for Cursor multi-plugin repository discovery

Codex:

```bash
codex plugin marketplace add SugarCasino/ts-sdks
codex plugin add sugar-mcp@sugar
```

Claude Code:

```bash
claude plugin marketplace add SugarCasino/ts-sdks
claude plugin install sugar-mcp@sugar
```

Inside an interactive Claude Code session, use `/plugin marketplace add SugarCasino/ts-sdks` and `/plugin install sugar-mcp@sugar` instead. For local development, replace `SugarCasino/ts-sdks` with `.` in either marketplace-add command.

To test locally in ChatGPT desktop, open the repository, restart the app, open the Plugins directory in Work mode or Codex, and install `sugar-mcp` from the `Sugar` source.

For local Cursor development, you can also copy or symlink `packages/mcp/plugin` into Cursor's local plugin directory and reload Cursor. If you only need the MCP tools, use the manual stdio configuration above.

## Tools

- `setup_session_wallet`
- `get_session_wallet`
- `fund_session_wallet`
- `open_play_session`
- `get_play_session`
- `end_play_session`
- `pause_play_session`
- `resume_play_session`
- `close_play_session`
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

All tools return text in `content` alongside `structuredContent`. Known tools return `isError: true` for invalid inputs and handler failures, and handler errors include text and structured details. An unknown tool name raises a JSON-RPC invalid-params error (`-32602`).

Hosts that support MCP Apps can display config, live game parameters, the NFT catalog and wallet holdings, referral rewards, SweetHouse plans, and transaction details in the bundled App. Read-only game plans open in the transaction inspector, which shows the Move target and required inputs.

### Wallet tools

- Paired browser wallet
  - `sugar_login`, `sugar_logout`, and `get_connection_status` manage the paired browser wallet.
  - `sugar_login` and `sugar_logout` launch the CLI from the running server's package version, use the locally configured browser origin, and open the mainnet or testnet pairing page in the default browser. They accept `timeoutMs` and `maxBodyBytes` inputs matching the CLI bridge options. `open: false` is rejected; run `sugar login --no-open` in a terminal to get the URL instead.
  - `get_wallet_balances` reads aggregate balances and `list_wallet_coins` reads paginated coin objects. Both accept an explicit address, and short and padded addresses use the same configured coin metadata. Balance reads combine all result pages and format amounts using configured or on-chain coin metadata, showing raw base units when token decimals are unavailable. Ordinary and session wallet balance reads return an error if the provider returns a missing, empty or repeated cursor on a nonterminal page. With no coin type, `list_wallet_coins` requests the configured SUI type.
  - Call `get_execution_status` with the request ID. The response and receipt lookup use the network where the request originated, even if the default network changes. Approval requires a matching digest, paired sender, and successful on-chain execution.
  - Requests expire if the wallet never reports submission. After a matching callback, an unavailable receipt produces `unconfirmed` with the expected digest. Poll the same request ID to retry receipt lookup without resubmitting the transaction.
- Local session wallet
  - `setup_session_wallet` opens a local, one-time setup page to create or recover one persistent session wallet shared by mainnet and testnet. It does not require a paired browser wallet. The page can also import a standard `suiprivkey...` export. Recovery phrases and private keys never pass through MCP, and private keys never enter the session-wallet JSON file. Only the local browser receives the single-use setup link.
  - Set `SUGAR_MCP_SESSION_SETUP_TIMEOUT_MS` to control how long local setup pages remain available. The built-in default is `600000`.
  - The signing key is stored in the operating-system keychain without a separate application passphrase. Do not use custom encrypted files.
  - MCP can keep multiple named session wallets and uses the first saved wallet by default. Local metadata updates are locked across processes. If setup is interrupted after the keychain write, MCP recovers the wallet on the next read. Keep the original recovery phrase or private-key backup to restore it later.
  - `get_session_wallet` returns the public address, formatted balances, and a funding QR code, plus a prefilled funding URL if a wallet is paired on the selected network. In an App-capable host, it shows a Session Wallet view with the same information for the selected network, or directs you to call `setup_session_wallet` if no wallet exists.
  - `fund_session_wallet` requires a paired wallet and opens a prefilled mcp-website transfer form. The user chooses an owned coin and amount, then reviews and signs the transfer in their browser.
  - Use a dedicated wallet with a small balance: fund it only with what the agent may wager, plus gas. Apart from the PvP join `maxStake`, MCP sets no per-transaction spending cap in session mode. The agent chooses the stake and bet count, and the session-wallet balance is the only limit.
  - For game tools, `mode: "execute", executionWallet: "session"` makes the session wallet the sender and submits immediately. `owner` is optional in this mode and, if supplied, must match the session-wallet address. `network` is required, so a session-wallet transaction never follows the network saved by an earlier login. Before signing the final transaction bytes, the server verifies the game action, SweetHouse object, signer and reward recipient.
- Play session
  - A play session lets the server place standard game bets (Coinflip, Keno, Limbo, Plinko, Range, Soccer and Wheel) for the paired wallet without a funded local wallet. The paired wallet approves once, in the browser, a stake limit per coin and an expiry. Stakes then come from the paired wallet's address balance through native Sui allowances, and the games pay the paired wallet.
  - Each opening creates its own local play session key, kept in the operating-system keychain for the paired wallet and network. It holds only the SUI that pays its gas, so it has no recovery phrase and nothing to back up. Sign a built opening within an hour, or build a new one: after that the server may drop its key. If it is lost, close the session with its `openingDigest` and open a new one.
  - `open_play_session` takes `coins` (one `stakeLimit` per coin type), `durationHours` (default 720, that is 30 days, at most 2160, that is 90 days) and `gasFloat` (SUI sent to the key for gas, default 0.1, at most 1). The `summary.playSession` of the result shows what the wallet approves: the session address, the stake limit per coin, the expiry, the gas and the partner. It supports `build`, `dry-run` and `execute`, which opens browser approval for the paired wallet. The paired wallet has one session on this device: while that session is open or paused, the opening is refused, so resume or close it instead. The opening names its allowances after its session address, replaces a used-up session of this device, deletes the wallet's expired play session allowances, keeps the sessions of other devices, moves the wallet's coin objects of each coin into its address balance and records the `partner` for every bet of the session.
  - `get_play_session` returns the status (`open`, `paused`, `expired`, `limit-reached` or `closed`), the status, stake limit and amount staked per coin, the expiry and the gas left on the key. A session is `open` while one of its coins can still be staked, and reads as `expired` from one minute before its expiry. `otherSessions` lists the wallet's sessions opened from other devices or with a lost key, each with its `openingDigest`.
  - For standard game tools, `executionWallet: "play-session"` builds the bet for the session key in every mode but `read-only`, and `mode: "execute"` signs and submits it immediately. `owner` is optional and, if supplied, must be the paired wallet. Execute requires `network`. Before signing, the server checks that the transaction holds only the session stake and the game's `play_with_session` on the configured SweetHouse, with at least the default gas budget. A session bet ignores `partner` and `useGasCoin`, and refuses `gasBudget`: a low budget would let losses land while wins run out of gas. The stake limit counts what is drawn from the wallet: the part of a bet paid by the wallet's free bets (`cashStake` below `stake`) is outside it.
  - `end_play_session` is signed by the session key, without browser approval. It pauses the session's allowances and returns the key's remaining SUI to the paired wallet, less the gas budget. It also returns the SUI left on the local keys whose session is closed.
  - `pause_play_session`, `resume_play_session` and `close_play_session` are signed by the paired wallet. They support `build`, `dry-run` and `execute`, which opens browser approval. Pausing stops the key's allowances; resuming gives the same key its paused allowances back, with the same limits and expiry, and is refused once they have expired or are used up, or when another key may sign for the session address; closing deletes them for good, so that a new session can open. `close_play_session` takes an `openingDigest` to close one of `otherSessions`. The wallet's owner can also revoke a session from their own wallet at any time, without this machine. Call `end_play_session` after closing to return the gas left on the key.
  - Play sessions need `packageIds.playSession` and `objectIds.playSessionRegistry`. The SDK has no default for them yet and execute rejects `config` overrides, so until it has, play sessions work only in `build` and `dry-run` with a custom `config`. The hosted approval site does not review play session transactions yet either, so `execute` refuses them unless a compatible approval site is configured.
- Command-line wallet management
  - Run `npx -y @sugarcasino/mcp@1.0.0-beta.7 login --network testnet` (or `mainnet`), `status`, `logout`, or `clean`.
  - Login uses a short-lived, localhost-only browser pairing flow and stores non-secret network-specific metadata in `~/.sugar-mcp/credentials.json` with owner-only permissions. Concurrent profile changes use a local `credentials-lock.sqlite` file for cross-process locking; the profiles remain in `credentials.json`. Pairing stores the canonical Sui address, and a malformed profile does not prevent other profiles from loading.
  - If the connected-wallet file uses an unrecognized format, profile reads return an empty profile list. Profile updates require a recognized format and leave the existing file intact if they fail.
  - `status` shows the current connection. `logout --all` disconnects every stored network and opens both logout pages when using the default Sugar mainnet and testnet web origins. `clean` deletes the paired-wallet credential file without opening a browser. Session wallets survive it: their metadata stays in `~/.sugar-mcp/session-wallets.json` and their signing keys stay in the operating-system keychain.
  - Set `SUGAR_MCP_BRIDGE_WEB_URL` or pass `--web-url` to use a local or custom connection-page origin. Use an HTTP(S) URL without credentials. Paths and trailing slashes resolve to the same browser origin.
  - Set `SUGAR_MCP_BRIDGE_TIMEOUT_MS` or pass `--timeout-ms` to control how long login, logout, and approval bridges wait before expiring. The default is `300000`.
  - Set `SUGAR_MCP_BRIDGE_MAX_BODY_BYTES` or pass `--max-body-bytes` to control the maximum browser callback JSON body size. The default is `16384` and the maximum is `1048576`.
  - Bridge URLs open automatically. Pass `--no-open` to CLI login or logout to print the URL or URLs only.
  - One MCP process keeps at most 8 approval, login, logout and session wallet setup pages open at once. Finish or wait for one to expire before starting another. Finished and unconfirmed approval statuses stay available to `get_execution_status` for one hour after their last update. The `timeoutMs` that `sugar_login` and `sugar_logout` accept is limited to 30 minutes.

Listing wallets skips malformed entries. If a wallet metadata file cannot be read or its format is unrecognized, restore the file before retrying. Malformed recovery phrases raise `TypeError`. Unsupported private-key schemes and oversized bridge requests raise `RangeError`. Wallet bridges and session setup validate 32-byte hexadecimal state tokens, then compare the decoded bytes with timing-safe equality. Setup pages display the error message. Operational failures, such as expired sessions or unavailable keychain storage, remain generic errors.

### Read tools

- `read_config`, `read_game_metadata`, `list_nfts`, wallet balance and coin reads, execution status, and the referral amount reads are read-only.
- SDK-backed reads accept shared `network`, `providerUrl` and `config` inputs. They build no transaction, so they do not accept `partner`.
- Wallet connection tools (`sugar_login`, `sugar_logout`, `get_connection_status`), `setup_session_wallet`, `fund_session_wallet` and `end_play_session` accept only `network` among the shared inputs. `get_execution_status` accepts only `requestId`.
- `read_game_metadata` also requires `game`. NFT and referral reads also require an `owner` address or SuiNS name.
- `list_nfts` returns owned NFTs in provider order and reports a pagination error if a nonterminal page has a missing or repeated cursor.
- Referral reads simulate the SDK's real claim transaction and return `0` when it cannot be claimed or simulated. `get_referral_commission` accepts an optional `coinType` that defaults to the configured SUI type. For USDC commissions, pass `config.sdk.coins.usdc.coinType` from `read_config` to both `get_referral_commission` and `build_referral_commission_claim_transaction`. Level-up USD rewards use configured USDC.

In hosts that support Apps, the NFT view has separate tables for the catalog and owned NFTs. It shows HTTPS NFT images as thumbnails and keeps unavailable or unsupported image URLs as text. Referral reads open a Referral Rewards view showing the referrer, reward type, coin type and simulated claimable amount.

### Transaction tools

All transaction tools accept the shared config inputs and support these `mode` values:

- `read-only`: resolves SDK config and returns the intended Move target, type arguments, required inputs, and notes.
- `build`: returns unsigned transaction bytes as base64 and a summary. The server decodes the sender, gas, resolved Move targets and object inputs from the bytes. The tool handler supplies `gameInputs`, such as coinflip `side`, Keno `configId` and `picks`, limbo `targetMultiplier`, plinko/wheel `configId`, and range points.
- `dry-run`: simulates the unsigned transaction through Mysten client APIs and returns a JSON-safe raw `dryRun` result plus a stable `dryRunSummary`. Failed dry-runs include an `errors` array extracted from the failed transaction status.
- `execute`: opens a paired-wallet approval request by default. For game and SweetHouse tools, `executionWallet: "session"` has MCP sign and execute immediately with the local session wallet. For standard game tools, `executionWallet: "play-session"` has the local play session key sign and execute.

Delayed SweetHouse claims and PvP cancellations accept the pool or lobby's Move coin type even when it has no configured decimals. Their summaries include `coinDecimals` when configured. Wagers, deposits and redeem requests still require configured precision.

Transaction summaries include the configured gas budget as raw MIST plus a SUI display value when `gasBudget` is provided or present on the built transaction.

Dry-run summaries include:

- `success` and `error`
- Gas computation, storage, rebate, non-refundable storage fee, and net gas delta as raw base units plus decimal-formatted display values
- Balance changes as raw base units with a display value for each asset, using each asset's configured decimals or raw base units for unknown assets
- Event amounts with their raw values. Their display fields use the transaction coin's precision when known and show labeled base units otherwise.
- Decoded event fields when available, including standard `BetResultEvent` game details such as `player_bet`, `coin_outcome`, `stake_amount`, and `outcome_amount`. The MCP App renders every parsed result field it receives, so non-coinflip games show their own parsed result keys.
- Only Sugar events from Sugar packages. The server resolves the original Sugar event type addresses through MVR once per network and process, and also accepts package IDs set in `config.packageIds`. It drops look-alike Sugar events from other packages. If MVR resolution fails, Sugar events of the affected types are left out, `errors` says so, and the next dry-run retries.

### Shared transaction inputs

For `build`, `dry-run`, and paired-wallet `execute`, provide `owner` as a raw Sui address, a SuiNS name such as `name.sui`, or a SuiNS subname such as `sub.name.sui`. The server resolves SuiNS owners through the configured network before building or dry-running the unsigned transaction. Paired execution checks that the sender in the built transaction matches the paired wallet on that network before opening browser approval. Session execution uses the session-wallet address, so no owner is required. Play session bets are always for the paired wallet, so no owner is required either. Use `read-only` to inspect a tool's requirements before providing an owner.

The hosted approval site supports games. For SweetHouse, NFT minting and referral claims, use `build` or `dry-run` mode, or configure a compatible approval site. SweetHouse also supports session execution.

NFT V1 mint transactions accept an optional `maxPrice` as a nonnegative integer string in MIST, such as `"1500000000"` for 1.5 SUI. The SDK rejects a transaction build when the configured factory price exceeds this cap.

PvP joins report the lobby stake and accept a currency-denominated `maxStake`, which session execution requires. Standard wager summaries include both the logical stake and the wallet contribution.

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

For SweetHouse session execution, MCP verifies the resolved action and SweetHouse object before signing the exact transaction bytes.

## Config

`network` defaults to the saved default network: the one set by the server `--network` option or the latest `login`, else `testnet`. Only `mainnet` and `testnet` are supported.

Before forwarding config overrides to the SDK, the server skips nested fields set to `undefined` and keeps concrete values, including zero. `execute` requests, paired or session, always use the default provider and SDK configuration and reject `config` and `providerUrl`; use `build` or `dry-run` to inspect a custom configuration. `open_play_session` rejects both in every mode, because each opening stores a key. `providerUrl` must use HTTPS and cannot name a localhost, loopback, private or link-local IP address.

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
		playSession?: string;
		playSessionOriginal?: string;
		plinko?: string;
		pvpCoinflip?: string;
		range?: string;
		soccer?: string;
		wheel?: string;
	};
	objectIds?: {
		sweetHouse?: string;
		nftV1Factory?: string;
		playSessionRegistry?: string;
	};
	coins?: {
		sui?: { coinType?: string; decimals?: number; priceInfoObjectId?: string };
		usdc?: { coinType?: string; decimals?: number; priceInfoObjectId?: string };
	};
}
```

Coin metadata overrides accept integer `decimals` from 0 through 255, matching Sui coin metadata. If `coins.sui` and `coins.usdc` map to the same Move type, give both entries the same decimals and price info object ID.

Game, referral, and core calls use the `@suigar/*` MVR package names by default. `packageIds` entries override them when needed. `nftV1` is not resolved from MVR, so it stays configured by network.

Pass the partner wallet address as the top-level `partner` option of a standard game tool or the PvP Coinflip create or join tool. The server forwards it through `sugar({ partner })`, and the SDK records it on those bets. Other tools do not accept it.

## Usage analytics

The server sends operational events to Sugar's EU PostHog project for initialization, tool calls, tool and resource listings, and resource reads. Events can include the registered tool name, mainnet or testnet, duration, and success or failure. A random identifier lasts for one server process. Telemetry is enabled by default and creates no person profile.

The server excludes tool arguments, results, errors and stack traces, RPC URLs, wallet addresses, approval links, and client-provided names and identifiers from telemetry.

To disable telemetry, append `--no-telemetry` to the server command (for example, `npx -y @sugarcasino/mcp@1.0.0-beta.7 --no-telemetry`), or set `SUGAR_MCP_TELEMETRY=0` in the server process environment. The environment variable accepts `0` or `false` to disable telemetry and `1` or `true` to enable it (case-insensitive). An explicit opt-out through the environment, CLI, or embedded server option takes precedence. Restart the MCP server after changing its launch configuration.

For embedded servers, pass `{ telemetry: false }` to `createSugarMcpServer` or `startSugarMcpServer`. The same environment opt-out applies.

## Documentation

The package includes [an agent skill](skills/sugar-mcp/SKILL.md) that loads full instructions, and references as needed, from [SugarCasino/agent-skills](https://github.com/SugarCasino/agent-skills) at the commit pinned for this release. Install the full skills with `npx skills add SugarCasino/agent-skills`.
