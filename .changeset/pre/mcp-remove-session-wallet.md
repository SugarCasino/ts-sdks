---
'@sugarcasino/mcp': minor
---

Remove the funded local session wallet and its recovery phrase: play sessions replace it for standard games.

- Remove `setup_session_wallet`, `get_session_wallet` and `fund_session_wallet`, the `sessionWalletId` input and `SUGAR_MCP_SESSION_SETUP_TIMEOUT_MS`.
- Standard game tools refuse `partner` and `useGasCoin` with `executionWallet: "play-session"`.
- Standard game tools no longer accept `executionWallet: "session"`. Open a play session with `open_play_session` and pass `executionWallet: "play-session"`.
- PvP Coinflip and SweetHouse tools no longer accept `executionWallet`: `execute` always asks the paired wallet, and the hosted approval site does not support SweetHouse.
- `open_play_session`, `pause_play_session`, `resume_play_session` and `close_play_session` support `execute` with the hosted approval site.
- The funds of an existing session wallet stay in it. To move them, import its recovery phrase or private key into a Sui wallet. The server no longer reads the wallet, but leaves its key in the operating-system keychain.
- Play session keys are kept in `~/.sugar-mcp/play-session-keys.json`, readable only by the user, instead of the operating-system keychain. The server no longer depends on `@napi-rs/keyring` or `@noble/ciphers`. Before upgrading, close an open play session with `close_play_session` on your current version: this version cannot read keys kept in the keychain, so it could neither bet with that session nor return its gas.
- `sugar_login` and `sugar_logout` run the installed CLI with the current Node.js instead of `npx`, and at most 8 at once. The CLI ignores `node_modules/.bin` directories in `PATH`.
- Requests to a custom `providerUrl` no longer follow redirects, which could reach a private address.
- Tool errors about wallet files no longer include the path of the home directory.
- Installing the server no longer downloads React, `clsx` and `tailwind-merge`: the bundled App already contains them.
