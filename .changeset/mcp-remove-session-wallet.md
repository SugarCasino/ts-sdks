---
'@sugarcasino/mcp': major
---

Remove the funded local session wallet and its recovery phrase: play sessions replace it for standard games.

- Remove `setup_session_wallet`, `get_session_wallet` and `fund_session_wallet`, the `sessionWalletId` input and `SUGAR_MCP_SESSION_SETUP_TIMEOUT_MS`.
- Standard game tools refuse `partner` and `useGasCoin` with `executionWallet: "play-session"` instead of ignoring them.
- Standard game tools no longer accept `executionWallet: "session"`. Open a play session with `open_play_session` and pass `executionWallet: "play-session"`.
- PvP Coinflip and SweetHouse tools no longer accept `executionWallet`: `execute` always asks the paired wallet, and the hosted approval site does not support SweetHouse.
- The funds of an existing session wallet stay in it. To move them, import its recovery phrase or private key into a Sui wallet. The server no longer reads the wallet, but leaves its key in the operating-system keychain.
