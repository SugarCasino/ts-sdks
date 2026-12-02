---
'@sugarcasino/mcp': patch
---

- Session-wallet execution (`mode: "execute"`, `executionWallet: "session"`) now requires an explicit `network`. It no longer falls back to the network saved by an earlier login or the server `--network` option, so the session wallet never signs on a network the request did not name.
- Wallet bridges and the session setup server keep the browser launcher page until the page proves it holds the bridge state or launch token. Another local process can no longer delete the launcher before the browser opens it.
- `sugar_login` and `sugar_logout` accept a `timeoutMs` of at most 30 minutes, so a model cannot leave a login or logout bridge listening for weeks. The CLI `--timeout-ms` option is unchanged.
- Unconfirmed approval statuses and their pending receipt lookups are dropped one hour after their last update, like finished statuses, instead of being kept for the life of the process.
