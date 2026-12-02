---
'@sugarcasino/mcp': patch
---

- Session-wallet execution (`mode: "execute"`, `executionWallet: "session"`) now requires an explicit `network`. It no longer falls back to the network saved by an earlier login or the server `--network` option, so the session wallet never signs on a network the request did not name.
- Wallet bridges and the session setup server keep the browser launcher page until the page proves it holds the bridge state or launch token. Another local process can no longer delete the launcher before the browser opens it.
- `sugar_login` and `sugar_logout` accept a `timeoutMs` of at most 30 minutes, so a model cannot leave a login or logout bridge listening for weeks. The CLI `--timeout-ms` option is unchanged.
- Unconfirmed approval statuses and their pending receipt lookups are dropped one hour after their last update, like finished statuses, instead of being kept for the life of the process.
- `sugar_login` and `sugar_logout` start their `npx` subprocess without inherited `npm_*` variables, so npm settings exported by a parent `npx` (such as a project registry) no longer apply to it.
- Read tools that query the Sui network (balances, coins, NFTs, game metadata, referral values, session wallet and execution status) now declare `openWorldHint: true`, because their results include third-party on-chain data. `read_config` and `get_connection_status` stay closed-world.
- Wallet bridges and the session setup server accept at most 16 connections at once and drop a client that has not sent its headers within 10 seconds or its whole request within 15 seconds, so another local process cannot hold unlimited unverified request bodies.
