---
'@sugarcasino/mcp': patch
---

Harden session-wallet execution, local bridges and network reads.

- Session-wallet execution (`mode: "execute"`, `executionWallet: "session"`) now requires an explicit `network`. It no longer falls back to the network saved by an earlier login or the server `--network` option, so the session wallet never signs on a network the request did not name.
- Wallet bridges and the session setup server keep the browser launcher page until the page proves it holds the bridge state or launch token. Another local process can no longer delete the launcher before the browser opens it.
- `sugar_login` and `sugar_logout` accept a `timeoutMs` of at most 30 minutes, so a model cannot leave a login or logout bridge listening for weeks. The CLI `--timeout-ms` option is unchanged.
- Unconfirmed approval statuses and their pending receipt lookups are dropped one hour after their last update, like finished statuses, instead of being kept for the life of the process.
- `sugar_login` and `sugar_logout` start their `npx` subprocess without inherited `npm_*` variables, so npm settings exported by a parent `npx` (such as a project registry) no longer apply to it.
- Read tools that query the Sui network (balances, coins, NFTs, game metadata, referral values, session wallet and execution status) now declare `openWorldHint: true`, because their results include third-party on-chain data. `read_config` and `get_connection_status` stay closed-world.
- Wallet bridges and the session setup server accept at most 16 connections at once and drop a client that has not sent its headers within 10 seconds or its whole request within 15 seconds, so another local process cannot hold unlimited unverified request bodies.
- Paired-wallet execute returns the approval URL (which carries the bridge state) only when the browser could not be opened.
- Session-wallet signing also checks the coin type of the Sugar call and, for PvP join and cancel, the game it targets.
- The hosted approval site is recognized by host name, so another scheme, port or a trailing dot no longer bypasses the game-only restriction. An empty `SUGAR_MCP_BRIDGE_WEB_URL` counts as unset.
- `sugar_login` and `sugar_logout` reject `open: false`, which left a bridge running whose URL nobody received. Use the CLI `--no-open` option instead.
- `providerUrl` also rejects IPv4-compatible and NAT64/6to4 IPv6 addresses, benchmarking, multicast and reserved ranges, and host names that resolve to a private address.
- Wallet balance reads stop after 30 seconds and look up on-chain metadata for at most 50 unknown coin types; the others show their type name.
- NFT names, descriptions and URLs, and fallback coin symbols, are returned without control characters and with bounded length.
- The session wallet setup page shows input errors, such as a missing confirmation or an invalid name, and lets you correct them on the same page instead of ending the setup. The recovery phrase is cleared once the wallet is saved or the page closes.
- The cross-process lock files in `~/.sugar-mcp` are created owner-only (0600), like the other wallet files.
