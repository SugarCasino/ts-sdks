---
'@sugarcasino/mcp': patch
---

Use the saved default network, fix the plugin manifests and remove unused tool inputs.

- Use the saved default network, set by the server `--network` option or the latest `login`, when a tool call omits `network`. Tool calls previously fell back to testnet regardless of the saved default.
- Report a missing `maxStake` for a session-wallet PvP Coinflip join as a tool error with structured `errors`, like other handler checks, instead of an input-validation error.
- Remove the `contextFileName` entry from `plugin/plugin.json`. It named an `AGENTS.md` file that the plugin never included.
- `sugar login` without `--network` pairs the saved default network, and uses testnet only when none is saved. It previously always paired testnet.
- A corrupt `credentials.json` now gives the "Restore the file" message for every read, including `get_connection_status`, `status` and `logout`, instead of a raw JSON parse error.
- Ignore the saved default network in a `credentials.json` with an unrecognized format, as profile reads already do. Tool calls then use testnet, matching `status`.
- Tag `get_execution_status` usage events with the network of the approval request, which the tool uses, instead of the `network` argument.
- Ship `plugin/mcp_config.json` so Antigravity registers the Sugar MCP server; Antigravity reads plugin servers from that file, not from `plugin.json`.
- Remove the `id` field from `plugin/plugin.json`, which the Antigravity plugin schema does not allow.
- When a tool call omits `network` and `credentials.json` is corrupt or unreadable, return the "Restore the file" error instead of silently using testnet. Calls that pass `network` still work.
- Remove tool inputs that had no effect. Calls that still send them now fail input validation with an unrecognized-key error:
  - `sugar_login`, `sugar_logout`: `config`, `providerUrl`, `partner` and `noOpen` (use `open: false`).
  - `get_connection_status`: `config`, `providerUrl`, `partner` and `noOpen`.
  - `setup_session_wallet`, `fund_session_wallet`, `get_execution_status`: `config`, `providerUrl` and `partner`.
  - `read_config`, `read_game_metadata`, `list_nfts`, `get_wallet_balances`, `list_wallet_coins`, `get_session_wallet`, `get_referral_commission`, `get_referral_level_up_usd_rewards`, `build_referral_commission_claim_transaction`, `build_referral_level_up_usd_rewards_claim_transaction`, `build_pvp_coinflip_cancel_transaction`, `build_nft_v1_mint_transaction`, `build_sweethouse_deposit_transaction`, `build_sweethouse_redeem_request_transaction`, `build_sweethouse_claim_own_redeem_request_after_delay_transaction`: `partner`.
- Decode dry-run Sugar events only from Sugar packages. The original event type addresses are resolved through MVR once per network and cached for the process; look-alike events from other packages are dropped. If resolution fails, those events are left out, `errors` explains why, and the next dry-run retries.
- Name the game of a dry-run `BetResultEvent` from its witness type, such as `core::BetResultEvent<pkg::coinflip::CoinFlip>`, rather than from the calling module, and verify the witness package too.
