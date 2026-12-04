---
'@sugarcasino/mcp': patch
---

Harden session-wallet execution, local bridges and network reads.

- Session-wallet execution (`mode: "execute"`, `executionWallet: "session"`) requires an explicit `network` and no longer falls back to the saved or `--network` default, so it never signs on a network the request did not name.
- Session-wallet signing also checks the coin type of the Sugar call and, for PvP join and cancel, the game it targets.
- Paired-wallet execute returns the approval URL, which carries the bridge state, only when the browser could not be opened.
- The hosted approval site is matched by host name, so another scheme, port or a trailing dot no longer bypasses the game-only restriction. An empty `SUGAR_MCP_BRIDGE_WEB_URL` counts as unset.
- `sugar_login` and `sugar_logout` cap `timeoutMs` at 30 minutes (the CLI `--timeout-ms` is unchanged) and reject `open: false`, which left an unreachable bridge running; use the CLI `--no-open`. Their `npx` subprocess no longer inherits `npm_*` variables, so npm settings from a parent `npx`, such as a project registry, do not apply.
- Wallet bridges and the session setup server keep the launcher page until the page proves it holds the bridge state or launch token, so another local process cannot delete it first. They accept at most 16 connections and drop a client that sends no headers within 10 seconds or no full request within 15 seconds.
- Unconfirmed approval statuses and their pending receipt lookups are dropped one hour after their last update, like finished ones, instead of living as long as the process.
- Read tools that query Sui (balances, coins, NFTs, game metadata, referral values, session wallet and execution status) declare `openWorldHint: true`, since their results include third-party on-chain data. `read_config` and `get_connection_status` stay closed-world.
- `providerUrl` also rejects IPv4-compatible and NAT64/6to4 IPv6 addresses, benchmarking, multicast and reserved ranges, and host names that resolve to a private address.
- Wallet balance reads stop after 30 seconds and fetch on-chain metadata for at most 50 unknown coin types; the others show their type name.
- NFT names, descriptions and URLs, and fallback coin symbols, are returned without control characters and with bounded length.
- The session setup page shows input errors, such as a missing confirmation or an invalid name, and lets you fix them without ending setup. The recovery phrase is cleared once the wallet is saved or the page closes.
- Cross-process lock files in `~/.sugar-mcp` are created owner-only (0600), like the other wallet files.
