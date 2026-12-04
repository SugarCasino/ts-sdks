---
'@sugarcasino/mcp': patch
---

Use the saved default network, fix the plugin manifests, remove unused tool inputs and verify dry-run events.

- A tool call without `network` uses the saved default (set by the server `--network` option or the latest `login`) instead of always testnet. If `credentials.json` is corrupt or unreadable, it returns the "Restore the file" error; calls that pass `network` still work.
- `sugar login` without `--network` pairs the saved default network, or testnet if none is saved, instead of always testnet.
- A corrupt `credentials.json` gives the "Restore the file" message on every read, including `get_connection_status`, `status` and `logout`, instead of a raw JSON parse error. A `credentials.json` in an unrecognized format has its saved default network ignored, so tool calls use testnet, matching `status`.
- A missing `maxStake` on a session-wallet PvP Coinflip join is a tool error with structured `errors` instead of an input-validation error.
- `get_execution_status` usage events carry the network of the approval request instead of the `network` argument.
- Plugin manifests: ship `plugin/mcp_config.json`, where Antigravity reads plugin servers, and remove from `plugin/plugin.json` the `id` field, which the Antigravity schema rejects, and `contextFileName`, which named an `AGENTS.md` the plugin never included.
- Remove tool inputs that had no effect. Sending them now fails input validation with an unrecognized-key error:
  - `sugar_login`, `sugar_logout`: `config`, `providerUrl`, `partner` and `noOpen` (use `open: false`).
  - `get_connection_status`: `config`, `providerUrl`, `partner` and `noOpen`.
  - `setup_session_wallet`, `fund_session_wallet`, `get_execution_status`: `config`, `providerUrl` and `partner`.
  - `read_config`, `read_game_metadata`, `list_nfts`, `get_wallet_balances`, `list_wallet_coins`, `get_session_wallet`, `get_referral_commission`, `get_referral_level_up_usd_rewards`, `build_referral_commission_claim_transaction`, `build_referral_level_up_usd_rewards_claim_transaction`, `build_pvp_coinflip_cancel_transaction`, `build_nft_v1_mint_transaction`, `build_sweethouse_deposit_transaction`, `build_sweethouse_redeem_request_transaction`, `build_sweethouse_claim_own_redeem_request_after_delay_transaction`: `partner`.
- Dry-run Sugar events are decoded only from Sugar packages, whose original addresses are resolved through MVR once per network and cached for the process. Look-alike events are dropped. If resolution fails, the events are left out, `errors` says why and the next dry-run retries.
- A dry-run `BetResultEvent` takes its game from its witness type, such as `core::BetResultEvent<pkg::coinflip::CoinFlip>`, instead of the calling module, and the witness package is verified too.
