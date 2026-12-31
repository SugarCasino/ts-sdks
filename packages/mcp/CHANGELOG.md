# @sugarcasino/mcp

## 1.0.0-beta.13

### Minor Changes

- [#184](https://github.com/SugarCasino/ts-sdks/pull/184) [`e9ea40b`](https://github.com/SugarCasino/ts-sdks/commit/e9ea40bb06877e3bca34b841b6754858a57ae54c) - Play session, login and logout tools report what really happened.

  - `end_play_session` still reports the pause when returning the gas of another key fails, and lists that failure in `refunds`.
  - `end_play_session` keeps the status of an expired or used-up session, and submits nothing for a paused session without gas to return.
  - `sugar_login` and `sugar_logout` reject invalid bridge options and environment variables instead of answering `pending`.
  - `get_connection_status` accepts only `network`. It ignored `timeoutMs`, `maxBodyBytes` and `open`.
  - The inspector no longer shows every `false` value as an error.

- [#178](https://github.com/SugarCasino/ts-sdks/pull/178) [`13790b1`](https://github.com/SugarCasino/ts-sdks/commit/13790b111b0ff7d8477c4f68b861858734bc098e) - `get_play_session` reports a usable session as `active` instead of `open`, like its allowances. This also applies to each entry of `otherSessions`.

### Patch Changes

- [#173](https://github.com/SugarCasino/ts-sdks/pull/173) [`eab7d41`](https://github.com/SugarCasino/ts-sdks/commit/eab7d4188259dabd932e4be065cc4e4975510efd) - Update the MCP server dependencies.

  - Declare `@modelcontextprotocol/client` as a dependency, so installs without automatic peer installation no longer report a missing peer of `@modelcontextprotocol/ext-apps`.
  - Update `@posthog/mcp` to `^1.17.0`.

- [#183](https://github.com/SugarCasino/ts-sdks/pull/183) [`70a17bd`](https://github.com/SugarCasino/ts-sdks/commit/70a17bdc0cc7514e51ba63b880c51ad00694d5a0) - Tool errors name a more specific error class, with the same messages.

  - `config` or `providerUrl` where only the trusted configuration is allowed reports `TypeError`.
  - A transaction sender other than the paired wallet reports `RangeError`.

- [#186](https://github.com/SugarCasino/ts-sdks/pull/186) [`fdb914d`](https://github.com/SugarCasino/ts-sdks/commit/fdb914d2742ebd8d782548115dbc9975d6dd7c8e) - Remove unused code from the server and the inspector App.

- [#190](https://github.com/SugarCasino/ts-sdks/pull/190) [`5caed25`](https://github.com/SugarCasino/ts-sdks/commit/5caed254a31ebb0da6b48dc41c960cfa587b7b6e) - The README no longer describes internals and local plugin testing.

- [#175](https://github.com/SugarCasino/ts-sdks/pull/175) [`39ecadd`](https://github.com/SugarCasino/ts-sdks/commit/39ecaddd01c15e5678d0243e0067be30ac58d07d) - Tests only, with no change to the published code.

- [#180](https://github.com/SugarCasino/ts-sdks/pull/180) [`0be9c14`](https://github.com/SugarCasino/ts-sdks/commit/0be9c14c855135c3e5975d20079d1bcd761dcc24) - Internal type organization only, with no change to the public API or tool behavior.
- Updated dependencies [[`cbacc2a`](https://github.com/SugarCasino/ts-sdks/commit/cbacc2acdeb63be0561b79ea470886b8bd1e8b31), [`70a17bd`](https://github.com/SugarCasino/ts-sdks/commit/70a17bdc0cc7514e51ba63b880c51ad00694d5a0), [`13790b1`](https://github.com/SugarCasino/ts-sdks/commit/13790b111b0ff7d8477c4f68b861858734bc098e), [`e9ea40b`](https://github.com/SugarCasino/ts-sdks/commit/e9ea40bb06877e3bca34b841b6754858a57ae54c), [`fdb914d`](https://github.com/SugarCasino/ts-sdks/commit/fdb914d2742ebd8d782548115dbc9975d6dd7c8e), [`5caed25`](https://github.com/SugarCasino/ts-sdks/commit/5caed254a31ebb0da6b48dc41c960cfa587b7b6e), [`39ecadd`](https://github.com/SugarCasino/ts-sdks/commit/39ecaddd01c15e5678d0243e0067be30ac58d07d)]:
  - @sugarcasino/sdk@1.0.0-beta.12

## 1.0.0-beta.12

### Patch Changes

- [#170](https://github.com/SugarCasino/ts-sdks/pull/170) [`a9ff8be`](https://github.com/SugarCasino/ts-sdks/commit/a9ff8be8a3de4e45f5ca6c6326ceaf53c9085b14) - Update `@posthog/mcp` to `^1.16.3` and `posthog-node` to `^6.13.5`.

## 1.0.0-beta.11

### Patch Changes

- [#159](https://github.com/SugarCasino/ts-sdks/pull/159) [`b27a66f`](https://github.com/SugarCasino/ts-sdks/commit/b27a66ffcf213a3c47ad019abfd0b96dad51d845) - Update `posthog-node` to `^6.13.2`.

- [#166](https://github.com/SugarCasino/ts-sdks/pull/166) [`b02486e`](https://github.com/SugarCasino/ts-sdks/commit/b02486eaf48f1e6919cc645061e44df5f2ad275c) - Call the SDK event parsers with their new options object, without changing tool inputs or results.

- [#163](https://github.com/SugarCasino/ts-sdks/pull/163) [`c699ef6`](https://github.com/SugarCasino/ts-sdks/commit/c699ef69968e6a63d7f5b3e08ea7c4a9687057dc) - Simplify the game transaction tools and wallet bridges internally, without changing tool inputs or results.

- [#167](https://github.com/SugarCasino/ts-sdks/pull/167) [`93e77eb`](https://github.com/SugarCasino/ts-sdks/commit/93e77eb63d9b5e1889dcccb5f13d69348db9c124) - Correct the README: play session availability on mainnet, `partner` on `open_play_session`, referral read errors and `maxPrice`.
- Updated dependencies [[`57c9756`](https://github.com/SugarCasino/ts-sdks/commit/57c975634ca877e0d5cb87acfca66277214f6454), [`b02486e`](https://github.com/SugarCasino/ts-sdks/commit/b02486eaf48f1e6919cc645061e44df5f2ad275c), [`93e77eb`](https://github.com/SugarCasino/ts-sdks/commit/93e77eb63d9b5e1889dcccb5f13d69348db9c124)]:
  - @sugarcasino/sdk@1.0.0-beta.11

## 1.0.0-beta.10

### Minor Changes

- [#137](https://github.com/SugarCasino/ts-sdks/pull/137) [`dfecc19`](https://github.com/SugarCasino/ts-sdks/commit/dfecc19f50b1af06e04238a846111f72548f45f8) - Remove the funded local session wallet and its recovery phrase: play sessions replace it for standard games.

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

### Patch Changes

- [#154](https://github.com/SugarCasino/ts-sdks/pull/154) [`458e3bd`](https://github.com/SugarCasino/ts-sdks/commit/458e3bd937cb6c61769fd9629d13dad406cc6173) - Update the Mysten SDKs, the MCP SDK to `^2.6.0`, `@modelcontextprotocol/ext-apps` to `^2.2.0`, `@posthog/mcp` to `^1.16.2` and `posthog-node` to `^6.13.1`.

  - Importing a Secp384r1 private key now fails with `Unsupported Sui private-key scheme: Secp384r1.`

- Updated dependencies [[`458e3bd`](https://github.com/SugarCasino/ts-sdks/commit/458e3bd937cb6c61769fd9629d13dad406cc6173), [`30b548c`](https://github.com/SugarCasino/ts-sdks/commit/30b548ce3b34ec87c0a6e68070dab37c609b524c)]:
  - @sugarcasino/sdk@1.0.0-beta.10

## 1.0.0-beta.9

### Patch Changes

- [#146](https://github.com/SugarCasino/ts-sdks/pull/146) [`bd9da24`](https://github.com/SugarCasino/ts-sdks/commit/bd9da24741f28c493e5674ae51e2f2d11326e865) - Publish the output of the single `build` script; the `build:ci` alias is removed.

- [#149](https://github.com/SugarCasino/ts-sdks/pull/149) [`61837cf`](https://github.com/SugarCasino/ts-sdks/commit/61837cf73288c253ad988e647aea775a9f26f48b) - The packaged skill stubs follow their skills: `sugar-mcp` drops its paired-execution notes, which the full skill's wallet reference already covers, and the `passkey-wallet` description names saving the passkey's credential ID and keeping the wallet after a disconnect.
- Updated dependencies [[`bd9da24`](https://github.com/SugarCasino/ts-sdks/commit/bd9da24741f28c493e5674ae51e2f2d11326e865)]:
  - @sugarcasino/sdk@1.0.0-beta.8

## 1.0.0-beta.8

### Major Changes

- [#130](https://github.com/SugarCasino/ts-sdks/pull/130) [`3e2359c`](https://github.com/SugarCasino/ts-sdks/commit/3e2359c5d9d8eb9b5eefe7dde2043c523978b1c5) - Play session tools apply the security audit's limits.

  - `open_play_session` defaults `durationHours` to 720 (30 days) and rejects more than 2160 (90 days), which `play_session` refuses.
  - `get_play_session` reports `limit-reached` when every allowance of the session is used up, and the `status` of each allowance.
  - `open_play_session` refuses to open while the paired wallet has a live or paused session for the local key, and no longer deletes the paused sessions of other devices: resume or close the session instead.
  - `pause_play_session`, `resume_play_session` and `close_play_session` let the paired wallet pause, resume or close the session, in `build`, `dry-run` or `execute` with browser approval.
  - `open_play_session` creates a key for each opening, kept per paired wallet and network, and rejects a `gasFloat` above 1 SUI, and `config` or `providerUrl` in every mode. Its summary shows the session address, the stake limit per coin, the expiry, the gas and the partner.
  - `open_play_session`, `pause_play_session`, `resume_play_session` and `close_play_session` refuse `execute` while the approval site is the hosted one, which shows game transactions only.
  - Standard game tools refuse `gasBudget` with `executionWallet: "play-session"`, and the server signs no session bet below the default gas budget.
  - `get_play_session` reports `open` while one coin can still be staked and lists the wallet's other sessions in `otherSessions`. `close_play_session` takes their `openingDigest` to close them without the key.
  - `resume_play_session` refuses a session address that another key may sign for.
  - `end_play_session` also returns the gas left on the local keys whose session is closed.
  - `end_play_session` pauses the session instead of ending it, and `get_play_session` reports `paused`. A session bet on a paused session is refused with a hint to resume it.

- [#126](https://github.com/SugarCasino/ts-sdks/pull/126) [`95ef05e`](https://github.com/SugarCasino/ts-sdks/commit/95ef05e31540947743eedd929cffe3cd763731b6) - Add play sessions, which let the server place standard game bets for the paired wallet without a funded local wallet.

  - `open_play_session` prepares the opening the paired wallet approves once: a stake limit per coin, an expiry and the gas of the local play session key. `get_play_session` reads the session, and `end_play_session` ends it and returns the gas.
  - Standard game tools accept `executionWallet: "play-session"`: the play session key signs, the stake comes from the paired wallet through its allowance and the payout returns to it.
  - `config` overrides accept `packageIds.playSession` and `objectIds.playSessionRegistry`. The SDK has defaults on testnet only.
  - `get_execution_status` no longer accepts `network`. It already ignored it and used the network of the request, so remove the argument from your calls.

### Patch Changes

- [#131](https://github.com/SugarCasino/ts-sdks/pull/131) [`abb097e`](https://github.com/SugarCasino/ts-sdks/commit/abb097eddbc06eb198a20343389a0d0644c59120) - Update `@modelcontextprotocol/server` to `^2.5.0`, `@posthog/mcp` to `^1.15.0`, `posthog-node` to `^6.9.0`, `@noble/ciphers` to `^2.5.0` and `@scure/bip39` to `^2.5.0`.

- [#128](https://github.com/SugarCasino/ts-sdks/pull/128) [`b876785`](https://github.com/SugarCasino/ts-sdks/commit/b87678537e6a08c9a0a95f61cc07984345c6522f) - Update the Mysten SDKs, `@posthog/mcp` to `^1.14.1` and `posthog-node` to `^6.8.2`.

- [#132](https://github.com/SugarCasino/ts-sdks/pull/132) [`7669dad`](https://github.com/SugarCasino/ts-sdks/commit/7669dad2f9866a2b14b82bf954648fb338b9e874) - Standard game tools with `executionWallet: "play-session"` reject a `metadata` value above 64 encoded bytes before signing, which `play_session` refuses.

- [#144](https://github.com/SugarCasino/ts-sdks/pull/144) [`ebfd1d8`](https://github.com/SugarCasino/ts-sdks/commit/ebfd1d899a339619767a08eb4c112258abbe20bd) - `owner` addresses are trimmed, and an empty `owner` is refused.

- [#124](https://github.com/SugarCasino/ts-sdks/pull/124) [`4472316`](https://github.com/SugarCasino/ts-sdks/commit/4472316a80967d697f169caa106213563de9f12b) - Update dependencies.
- Updated dependencies [[`b876785`](https://github.com/SugarCasino/ts-sdks/commit/b87678537e6a08c9a0a95f61cc07984345c6522f), [`dfc176e`](https://github.com/SugarCasino/ts-sdks/commit/dfc176e35b2becb3f902d9aa45674dafe8dccd36), [`fa9a903`](https://github.com/SugarCasino/ts-sdks/commit/fa9a9035925f0be1c6dc02c03d0a707e69911414), [`2298df2`](https://github.com/SugarCasino/ts-sdks/commit/2298df2570bee7a76482fa413c291cfe38ff8d26), [`3e2359c`](https://github.com/SugarCasino/ts-sdks/commit/3e2359c5d9d8eb9b5eefe7dde2043c523978b1c5), [`95ef05e`](https://github.com/SugarCasino/ts-sdks/commit/95ef05e31540947743eedd929cffe3cd763731b6), [`7669dad`](https://github.com/SugarCasino/ts-sdks/commit/7669dad2f9866a2b14b82bf954648fb338b9e874)]:
  - @sugarcasino/sdk@1.0.0-beta.7

## 1.0.0-beta.7

### Patch Changes

- [#118](https://github.com/SugarCasino/ts-sdks/pull/118) [`583585f`](https://github.com/SugarCasino/ts-sdks/commit/583585f5a3346f16a41ca2bd84162f064fb243c5) - Update dependencies.

## 1.0.0-beta.6

### Patch Changes

- [#110](https://github.com/SugarCasino/ts-sdks/pull/110) [`8d36c86`](https://github.com/SugarCasino/ts-sdks/commit/8d36c86e81813a5d48a833ce3fc6cc7103adabdd) - Options forwarded to Sui and SDK APIs drop `undefined` fields through the SDK's `optionalOptions`, which keeps a `__proto__` key as a plain field. Tool results are unchanged.

- [#112](https://github.com/SugarCasino/ts-sdks/pull/112) [`269b069`](https://github.com/SugarCasino/ts-sdks/commit/269b069308b06a3a1f115434136f123aad20d0af) - Formatting only: blank lines between top-level declarations and module constants at the top of their files.

- [#113](https://github.com/SugarCasino/ts-sdks/pull/113) [`c66c56f`](https://github.com/SugarCasino/ts-sdks/commit/c66c56f472482f9c75e8b1f7ef1296a3210b16ea) - Expand the tool descriptions.

  - They cover `execute` mode, when `owner` is required, the pending login and logout flows, connection and execution status results, and the `requestId`, `cursor` and `limit` parameters.
  - Game tools give the meaning, range and rounding of `betCount`, `targetMultiplier`, `leftPoint` and `rightPoint`, and where to read their live limits.

- Updated dependencies [[`8d36c86`](https://github.com/SugarCasino/ts-sdks/commit/8d36c86e81813a5d48a833ce3fc6cc7103adabdd), [`269b069`](https://github.com/SugarCasino/ts-sdks/commit/269b069308b06a3a1f115434136f123aad20d0af)]:
  - @sugarcasino/sdk@1.0.0-beta.6

## 1.0.0-beta.5

### Patch Changes

- [#94](https://github.com/SugarCasino/ts-sdks/pull/94) [`ebbb10d`](https://github.com/SugarCasino/ts-sdks/commit/ebbb10dce8620dfe79722db132c065e3184b3192) - Standard game transaction summaries include `betCount` (default `1`), so approval pages and the inspector App show how many bets a request places.

- [#98](https://github.com/SugarCasino/ts-sdks/pull/98) [`38b3c69`](https://github.com/SugarCasino/ts-sdks/commit/38b3c69a7e491f56397d5f10a42e6aed7d5b6361) - Use the saved default network, fix the plugin manifests, remove unused tool inputs and verify dry-run events.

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

- [#93](https://github.com/SugarCasino/ts-sdks/pull/93) [`71e1bd1`](https://github.com/SugarCasino/ts-sdks/commit/71e1bd1ca88fd9b7aa02c2e6bb27128e52f4c5dd) - Restrict accepted and linked URLs.

  - Reject `providerUrl` hosts that are localhost or a loopback, private, link-local or unspecified IP address.
  - Show inspector action links only for HTTPS URLs or the local wallet bridge on loopback HTTP.

- [#92](https://github.com/SugarCasino/ts-sdks/pull/92) [`b09800a`](https://github.com/SugarCasino/ts-sdks/commit/b09800a9014ed7afa6e73fe2cdeedff1ce2e177e) - Harden the local wallet bridges and launcher pages.

  - Wallet bridges accept requests only for the `127.0.0.1` address they listen on; a login bridge rejects all requests after a successful login.
  - The launcher page escapes `<` in the target URL so it cannot close its script element. It is removed once the opened page reaches the local server, or after 60 seconds, so a killed process leaves none behind.
  - Bridge and session setup timeouts above 2147483647 ms are rejected instead of expiring almost immediately.
  - `--max-body-bytes` and `SUGAR_MCP_BRIDGE_MAX_BODY_BYTES` are capped at 1048576 bytes.
  - One process keeps at most 8 approval, login, logout and session setup pages open; extra requests fail with retry instructions.
  - Finished approval statuses are dropped from memory after one hour. Pending and unconfirmed requests stay available.
  - Wallet failure text also drops Unicode format characters such as bidirectional overrides.
  - `sugar_login` and `sugar_logout` start `npx` from the home directory instead of the MCP client's working directory.
  - The setup server rejects session wallet names over 80 characters with a 400 error.
  - `clean` says it removed only the paired wallet credentials and kept session wallets, whose signing keys stay in the operating-system keychain.

- [#95](https://github.com/SugarCasino/ts-sdks/pull/95) [`2f84da6`](https://github.com/SugarCasino/ts-sdks/commit/2f84da68ac77605565cf8f9532e6dbdd424a3a32) - Pin release references and correct the plugin manifests.

  - Bundled agent skill links point to a fixed `SugarCasino/agent-skills` commit per release instead of the moving `main` branch.
  - README install and run examples use the exact package version instead of the moving `beta` tag.
  - Plugin manifests state that the server can sign and submit transactions with a local session wallet and opens local browser pages for wallet pairing.

- [#107](https://github.com/SugarCasino/ts-sdks/pull/107) [`c5fa722`](https://github.com/SugarCasino/ts-sdks/commit/c5fa722cde12c55278ee080ba199e04d677969d0) - Harden session-wallet execution, local bridges and network reads.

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

- [#105](https://github.com/SugarCasino/ts-sdks/pull/105) [`29d477b`](https://github.com/SugarCasino/ts-sdks/commit/29d477b00b7332aeaf2ccb0413906e788018be08) - Update dependencies. Each tool call's analytics event is tagged with the network its result reports, through the new `@posthog/mcp` `resultProperties` option, instead of the network inferred from the request.
- Updated dependencies [[`7335e9b`](https://github.com/SugarCasino/ts-sdks/commit/7335e9b27f00764d75f79e5644b37a67d6174a33), [`95e0b12`](https://github.com/SugarCasino/ts-sdks/commit/95e0b128f4e8f876f904d1d8a3050ec08bf81ba7), [`bff751a`](https://github.com/SugarCasino/ts-sdks/commit/bff751a984c448e1ee28ce42e67781a45ca52d8f), [`2f84da6`](https://github.com/SugarCasino/ts-sdks/commit/2f84da68ac77605565cf8f9532e6dbdd424a3a32)]:
  - @sugarcasino/sdk@1.0.0-beta.5

## 1.0.0-beta.4

### Minor Changes

- [#87](https://github.com/SugarCasino/ts-sdks/pull/87) [`e2bfb52`](https://github.com/SugarCasino/ts-sdks/commit/e2bfb52218b36bd3e443de612b5aaf5f7522457a) - Keep local secrets off command lines and reject risky overrides.

  - Pairing, approval, logout and session-wallet setup pages open through an owner-only local launcher file, so pairing state and setup tokens stay off browser command lines.
  - Every `execute` request, including paired-wallet approval, rejects `config` and `providerUrl` overrides; use `build` or `dry-run` to inspect a custom configuration. `providerUrl` must use HTTPS.
  - Provider pagination stops at 100 pages per tool call, wallet coin metadata resolves in small batches, and on-chain coin symbols are shortened.
  - Failure text reported through `get_execution_status` is bounded and flattened.
  - Session setup rejects oversized forms, shows a fixed message for invalid private keys and clears the generated recovery phrase when it ends.
  - `clean` states that it removes only the paired wallet credentials.

### Patch Changes

- Updated dependencies [[`e2bfb52`](https://github.com/SugarCasino/ts-sdks/commit/e2bfb52218b36bd3e443de612b5aaf5f7522457a)]:
  - @sugarcasino/sdk@1.0.0-beta.4

## 1.0.0-beta.3

### Major Changes

- [#73](https://github.com/SugarCasino/ts-sdks/pull/73) [`c165404`](https://github.com/SugarCasino/ts-sdks/commit/c165404e55862f6246e1f5abebc0b14d2da51dc5) - Commission reads, plans and claims now default to configured SUI. Pass the configured USDC type as coinType to retain the previous commission currency. Level-up USD rewards continue to use USDC.

- [#31](https://github.com/SugarCasino/ts-sdks/pull/31) [`c85378b`](https://github.com/SugarCasino/ts-sdks/commit/c85378b6852ebba0b0bc55ae036d5eef58bf168b) - Cap session PvP joins and show spending more clearly.

  - Session PvP joins require a currency-denominated `maxStake` and report the lobby stake.
  - Standard wager summaries and the inspector show the wallet contribution.
  - Simulated balance changes use each asset’s decimals.
  - MCP discovery marks spend-capable tools as destructive.

### Minor Changes

- [#32](https://github.com/SugarCasino/ts-sdks/pull/32) [`894fd61`](https://github.com/SugarCasino/ts-sdks/commit/894fd618b49d8d30d51d6f6fb3deb5903c54f5c6) - Recover wallet receipts and profile updates reliably.

  - An unconfirmed wallet submission keeps its digest, and the execution status tool retries the receipt lookup.
  - Concurrent wallet profile updates are preserved through locked atomic writes.

### Patch Changes

- [#62](https://github.com/SugarCasino/ts-sdks/pull/62) [`e26ba3b`](https://github.com/SugarCasino/ts-sdks/commit/e26ba3b8754682133cc0473a4850ff9a0fa599b8) - Apply the same JSON object check to login, approval and logout callbacks.

- [#38](https://github.com/SugarCasino/ts-sdks/pull/38) [`7f4f815`](https://github.com/SugarCasino/ts-sdks/commit/7f4f8158c36ca682fd4df1c2172c4a417ee3f442) - Validate coin metadata decimals against Sui's supported range in tool inputs.

- [#76](https://github.com/SugarCasino/ts-sdks/pull/76) [`7ea6b2c`](https://github.com/SugarCasino/ts-sdks/commit/7ea6b2cbbc44444dc0ba34cee784133d5dc4aba3) - Use labeled base units for unknown token precision in dry-run balances and events while retaining the SUI precision for gas.

- [#77](https://github.com/SugarCasino/ts-sdks/pull/77) [`85f22e9`](https://github.com/SugarCasino/ts-sdks/commit/85f22e905fef5fa8d9a8dfc514503d4a42fdbdca) - Preserve own JSON fields such as **proto** in nested game details and flattened dry-run events.

- [#39](https://github.com/SugarCasino/ts-sdks/pull/39) [`9b4db64`](https://github.com/SugarCasino/ts-sdks/commit/9b4db64b7c1159bf616d264c31bff3a629c0fc54) - Tighten paired-wallet execution.

  - Status and receipt lookups, including polling an unconfirmed submission, stay on the originating network.
  - Check the final transaction sender against the paired wallet before opening approval.
  - Tool discovery describes the paired and session execution paths.

- [#64](https://github.com/SugarCasino/ts-sdks/pull/64) [`29421ee`](https://github.com/SugarCasino/ts-sdks/commit/29421ee5f8491122a8aa70f55c8e1dd70cfc4f70) - Expand numeric scientific notation before converting currency amounts to base units, including one MIST.

- [#63](https://github.com/SugarCasino/ts-sdks/pull/63) [`8f9697e`](https://github.com/SugarCasino/ts-sdks/commit/8f9697e8448d9ce09c5db02a50934682226b012c) - Route read-only game plans to the transaction view and retain game metadata routing for live parameter responses.

- [#74](https://github.com/SugarCasino/ts-sdks/pull/74) [`3eac468`](https://github.com/SugarCasino/ts-sdks/commit/3eac468d0bccb5f6056718eb64aaa09c00eefa2c) - Validate explicit Keno bet counts against the selected coin and board configuration before building or executing a transaction.

- [#61](https://github.com/SugarCasino/ts-sdks/pull/61) [`3acb821`](https://github.com/SugarCasino/ts-sdks/commit/3acb8218d2875e54b6e81bdbe4595a58c64b50a1) - Read owned NFTs through the final page. Reject missing or repeated nonterminal cursors.

- [#37](https://github.com/SugarCasino/ts-sdks/pull/37) [`8ea4ed4`](https://github.com/SugarCasino/ts-sdks/commit/8ea4ed490fe1efd584e3e296674cbc076d350989) - Expose an optional maximum NFT mint price in MIST.

- [#33](https://github.com/SugarCasino/ts-sdks/pull/33) [`fd9c838`](https://github.com/SugarCasino/ts-sdks/commit/fd9c8385160af22bd0818c16e812d95f23d840de) - Allow compatible minor and patch releases of `@posthog/mcp` and `posthog-node` when installing the MCP server.

- [#30](https://github.com/SugarCasino/ts-sdks/pull/30) [`ca6f196`](https://github.com/SugarCasino/ts-sdks/commit/ca6f19675b7d9be22b024285df563915d6bbe887) - Use the npm `beta` tag in the README install examples, because `latest` does not point to a release with the server yet.

- [#36](https://github.com/SugarCasino/ts-sdks/pull/36) [`c077100`](https://github.com/SugarCasino/ts-sdks/commit/c07710020961cbd704e8ff497b40cd778a929ae5) - Report the V2 level-up rewards claim target in referral transaction plans.

- [#84](https://github.com/SugarCasino/ts-sdks/pull/84) [`064c830`](https://github.com/SugarCasino/ts-sdks/commit/064c8307e1cf42f1ac78fcc7435bbc87b9aa6c79) - Reuse the normalized paired wallet address when tracking an unconfirmed transaction receipt.

- [#82](https://github.com/SugarCasino/ts-sdks/pull/82) [`cf9c4ef`](https://github.com/SugarCasino/ts-sdks/commit/cf9c4ef50d5c39b5399e532f7de8ee72d82129d1) - Internal cleanup of read-only plans and cursor checks.

  - Resolve each referral or SweetHouse package ID once per read-only plan, for both the transaction target and package metadata.
  - NFT and wallet balance reads share continuation cursor validation.

- [#75](https://github.com/SugarCasino/ts-sdks/pull/75) [`2080dd0`](https://github.com/SugarCasino/ts-sdks/commit/2080dd075e95eb9178d034efbb8ee6a7aa2d9b19) - Read sender, gas, object inputs and Move targets from serialized transactions. Share browser approval construction, verify the session owner and resolve named packages before signing. Accept amountless claims and cancellations for coins without configured precision.

- [#34](https://github.com/SugarCasino/ts-sdks/pull/34) [`a2f042d`](https://github.com/SugarCasino/ts-sdks/commit/a2f042d79ce5031fb1e33e1fb1b5c94163ce4089) - Limit usage analytics to operational metadata and omit raw requests, results and error details. Disable telemetry with `--no-telemetry`, `SUGAR_MCP_TELEMETRY=0`, or the embedded server option `telemetry: false`.

- [#65](https://github.com/SugarCasino/ts-sdks/pull/65) [`8d394a3`](https://github.com/SugarCasino/ts-sdks/commit/8d394a3024d9b31abdcf231987cc71d6d684e83c) - Use configured SUI for unspecified wallet coin queries. Preserve base units when precision is unknown, normalize coin metadata lookup and validate balance continuations.

- [#43](https://github.com/SugarCasino/ts-sdks/pull/43) [`eb40b43`](https://github.com/SugarCasino/ts-sdks/commit/eb40b435ec8650fe81c208f1f9322256f49a0ffd) - Keep matching wallet approval retries idempotent and reject conflicting callbacks during receipt verification.

- [#85](https://github.com/SugarCasino/ts-sdks/pull/85) [`b9dd669`](https://github.com/SugarCasino/ts-sdks/commit/b9dd6690bdb61ef1f01558058277fecedfeba41c) - Use Vitest assertions to verify that wallet file operations wait for the process holding the lock to exit.

- [#49](https://github.com/SugarCasino/ts-sdks/pull/49) [`c9467fb`](https://github.com/SugarCasino/ts-sdks/commit/c9467fb6788544590da64c4267189129ca9179ae) - Normalize custom wallet URLs to their HTTP(S) origin so a trailing slash or path works for browser approval callbacks.

- [#27](https://github.com/SugarCasino/ts-sdks/pull/27) [`b5dc1f6`](https://github.com/SugarCasino/ts-sdks/commit/b5dc1f656f5ed281bf2d841aff98539566d151eb) - Name the wallet pagination, bridge, and session setup defaults, and use the same token lengths for generation and validation.

  Reuse the Move `u8` validation schema for Keno picks and game configuration IDs.

  Use the MCP SDK's protocol version error code and name the default QR code border and scale.

- [#40](https://github.com/SugarCasino/ts-sdks/pull/40) [`f24459d`](https://github.com/SugarCasino/ts-sdks/commit/f24459da38f7f3ddc44abbb5a736a7417a93e630) - Make wallet storage resilient to malformed or interrupted writes.

  - Pairing validates and normalizes connected wallet addresses, and a malformed profile no longer makes healthy ones unavailable.
  - Unrecognized connected-wallet metadata still reads as an empty profile, and a refused profile update leaves the file intact.
  - Session wallet saves interrupted between the system keychain and the local index are recovered, and listing and selection use one index snapshot.

- [#29](https://github.com/SugarCasino/ts-sdks/pull/29) [`8fc2797`](https://github.com/SugarCasino/ts-sdks/commit/8fc2797cf96d2b1bb24fa3bc62792774c8820961) - Send anonymous usage analytics to Sugar's PostHog project for tool calls, tool and resource listings, initialization and tool errors, each tagged with the Sui network it uses. Before sending, remove the wallet bridge `state` from URLs, replace the home directory with `~`, and reduce a custom `providerUrl` to its origin.
- Updated dependencies [[`b5dc1f6`](https://github.com/SugarCasino/ts-sdks/commit/b5dc1f656f5ed281bf2d841aff98539566d151eb), [`28dfc83`](https://github.com/SugarCasino/ts-sdks/commit/28dfc834704abf486f671310275004d9cab3a8cd), [`5dbce4c`](https://github.com/SugarCasino/ts-sdks/commit/5dbce4c3d3c12886701812ac99bae0fa1f8eacb5), [`7f4f815`](https://github.com/SugarCasino/ts-sdks/commit/7f4f8158c36ca682fd4df1c2172c4a417ee3f442), [`ef3c1d1`](https://github.com/SugarCasino/ts-sdks/commit/ef3c1d10be2d23db93be2002e5b90f18ae719436), [`8f2f9e0`](https://github.com/SugarCasino/ts-sdks/commit/8f2f9e089c912ecc90ea8d6cad33f240bc648477), [`c85378b`](https://github.com/SugarCasino/ts-sdks/commit/c85378b6852ebba0b0bc55ae036d5eef58bf168b), [`5700888`](https://github.com/SugarCasino/ts-sdks/commit/5700888cd3dc36442634afb1504362c6a6685925), [`a4b6e1b`](https://github.com/SugarCasino/ts-sdks/commit/a4b6e1bafe09c9b46884d32be3a0b7045daf22d9), [`eb40b43`](https://github.com/SugarCasino/ts-sdks/commit/eb40b435ec8650fe81c208f1f9322256f49a0ffd), [`fe25e27`](https://github.com/SugarCasino/ts-sdks/commit/fe25e271ef6434ad87d6078508d9789e844217d3)]:
  - @sugarcasino/sdk@1.0.0-beta.3

## 0.0.1-beta.2

### Patch Changes

- [#24](https://github.com/SugarCasino/ts-sdks/pull/24) [`2574674`](https://github.com/SugarCasino/ts-sdks/commit/25746741c58d9337f2f1aeb5120e59d73c45bf10) - Upgrade to Sui SDK 3 and use the sender from the on-chain receipt to confirm browser wallet execution without requesting the full transaction data.
- Updated dependencies [[`2574674`](https://github.com/SugarCasino/ts-sdks/commit/25746741c58d9337f2f1aeb5120e59d73c45bf10), [`2574674`](https://github.com/SugarCasino/ts-sdks/commit/25746741c58d9337f2f1aeb5120e59d73c45bf10)]:
  - @sugarcasino/sdk@1.0.0-beta.2

## 0.0.1-beta.1

### Patch Changes

- [#15](https://github.com/SugarCasino/ts-sdks/pull/15) [`9aecdf1`](https://github.com/SugarCasino/ts-sdks/commit/9aecdf106e43595577f386e1eb017babd7ec6052) - Report unsupported connected-wallet actions before building a transaction for the hosted approval site.

- [#22](https://github.com/SugarCasino/ts-sdks/pull/22) [`31d1ef3`](https://github.com/SugarCasino/ts-sdks/commit/31d1ef339e0131fafb9bf6c941cafedda306a376) - Share the default network definition across CLI login, tool schemas, and wallet credentials.

- [#20](https://github.com/SugarCasino/ts-sdks/pull/20) [`053a914`](https://github.com/SugarCasino/ts-sdks/commit/053a91442864f1507bdffe4ef3c57b94d7084b9c) - Start transaction error messages with a capital letter and quote literal execution modes.

- [#15](https://github.com/SugarCasino/ts-sdks/pull/15) [`9aecdf1`](https://github.com/SugarCasino/ts-sdks/commit/9aecdf106e43595577f386e1eb017babd7ec6052) - Verify the requested transaction digest, sender and on-chain result before reporting connected-wallet execution as approved.

- [#21](https://github.com/SugarCasino/ts-sdks/pull/21) [`395707c`](https://github.com/SugarCasino/ts-sdks/commit/395707ceae186958dadf21c0f5336cb51f458f3b) - Use the same hosted origin definitions for wallet URL defaults and approval checks.

- [#15](https://github.com/SugarCasino/ts-sdks/pull/15) [`9aecdf1`](https://github.com/SugarCasino/ts-sdks/commit/9aecdf106e43595577f386e1eb017babd7ec6052) - Use the locally configured browser origin for wallet pairing and advertise login and logout as state-changing tools.

- [#13](https://github.com/SugarCasino/ts-sdks/pull/13) [`22b6b08`](https://github.com/SugarCasino/ts-sdks/commit/22b6b08616a1e8851ade868f56eac530eff52140) - Validate the resolved game action and reward recipient and sign the exact verified bytes using the default provider.

- [#12](https://github.com/SugarCasino/ts-sdks/pull/12) [`bfef27f`](https://github.com/SugarCasino/ts-sdks/commit/bfef27fdd9e36ff7aeb087c3ce353e9a54b7e4fb) - Open wallet setup directly in the local browser, require one-time authorization for setup, and make wallet lookup read-only.

- [#22](https://github.com/SugarCasino/ts-sdks/pull/22) [`31d1ef3`](https://github.com/SugarCasino/ts-sdks/commit/31d1ef339e0131fafb9bf6c941cafedda306a376) - Share tool names across MCP registration, configuration results, and inspector guidance.

- [#13](https://github.com/SugarCasino/ts-sdks/pull/13) [`22b6b08`](https://github.com/SugarCasino/ts-sdks/commit/22b6b08616a1e8851ade868f56eac530eff52140) - Restrict SweetHouse session signing to the selected action on the official package and SweetHouse object.

- [#19](https://github.com/SugarCasino/ts-sdks/pull/19) [`750c1cd`](https://github.com/SugarCasino/ts-sdks/commit/750c1cd7fa05a90c627e3350dca26750c6757405) - Update dependencies.
- Updated dependencies [[`fd06a01`](https://github.com/SugarCasino/ts-sdks/commit/fd06a01d1a8ff1919f9e3196899ee79dbcc69691), [`adef58b`](https://github.com/SugarCasino/ts-sdks/commit/adef58b0f0bcb11ee096e186cd3752f983e5acba), [`adef58b`](https://github.com/SugarCasino/ts-sdks/commit/adef58b0f0bcb11ee096e186cd3752f983e5acba)]:
  - @sugarcasino/sdk@0.1.0-beta.1

## 0.0.1-beta.0

### Patch Changes

- [#5](https://github.com/SugarCasino/ts-sdks/pull/5) [`a03386f`](https://github.com/SugarCasino/ts-sdks/commit/a03386f61f9aa4821cd8c4e3cb0166aa03206b11) - Decode supported binary simulation events once when preparing dry-run summaries.

- [#3](https://github.com/SugarCasino/ts-sdks/pull/3) [`514628b`](https://github.com/SugarCasino/ts-sdks/commit/514628bb3fe99d53d2ea61e137133d6756076d1b) - Publish the SDK, MCP server, and Suifrens display library under the `@sugarcasino` npm scope. Update installations and imports to `@sugarcasino/sdk`, `@sugarcasino/mcp`, and `@sugarcasino/suifrens-display-system`, including their existing subpaths.

- [#2](https://github.com/SugarCasino/ts-sdks/pull/2) [`4cf7ebd`](https://github.com/SugarCasino/ts-sdks/commit/4cf7ebd680f475c36f11b0a5ae129d7b39e8a8f0) - Validate saved session-wallet metadata and browser callback payloads before using them, ignoring malformed wallet entries. Keep tool schemas and handler types aligned, and validate network and coin-side inputs against the SDK's supported choices. Invalid coin-side errors identify the field and its allowed values.

  Handle rejected local HTTP request handlers without unhandled promises. Use nullish checks for absent inputs while preserving JSON null values and promise rejection behavior in tools.

- Updated dependencies [[`4cf7ebd`](https://github.com/SugarCasino/ts-sdks/commit/4cf7ebd680f475c36f11b0a5ae129d7b39e8a8f0), [`514628b`](https://github.com/SugarCasino/ts-sdks/commit/514628bb3fe99d53d2ea61e137133d6756076d1b), [`a03386f`](https://github.com/SugarCasino/ts-sdks/commit/a03386f61f9aa4821cd8c4e3cb0166aa03206b11)]:
  - @sugarcasino/sdk@0.1.0-beta.0
