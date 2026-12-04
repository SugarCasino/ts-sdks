# @sugarcasino/mcp

## 1.0.0-beta.7

### Patch Changes

- [#118](https://github.com/SugarCasino/ts-sdks/pull/118) [`583585f`](https://github.com/SugarCasino/ts-sdks/commit/583585f5a3346f16a41ca2bd84162f064fb243c5) - Update dependencies.

## 1.0.0-beta.6

### Patch Changes

- [#110](https://github.com/SugarCasino/ts-sdks/pull/110) [`8d36c86`](https://github.com/SugarCasino/ts-sdks/commit/8d36c86e81813a5d48a833ce3fc6cc7103adabdd) - Options forwarded to Sui and SDK APIs now drop `undefined` fields through the SDK's `optionalOptions`, which also keeps a `__proto__` key as a plain field. Tool results are unchanged.

- [#112](https://github.com/SugarCasino/ts-sdks/pull/112) [`269b069`](https://github.com/SugarCasino/ts-sdks/commit/269b069308b06a3a1f115434136f123aad20d0af) - Adds blank lines between top-level declarations and moves module constants to the top of their files. Behavior is unchanged.

- [#113](https://github.com/SugarCasino/ts-sdks/pull/113) [`c66c56f`](https://github.com/SugarCasino/ts-sdks/commit/c66c56f472482f9c75e8b1f7ef1296a3210b16ea) - Expand the tool descriptions.

  - Tool descriptions now cover `execute` mode, when `owner` is required, the pending login and logout flows, connection and execution status results, and the `requestId`, `cursor` and `limit` parameters.
  - Game tool descriptions give the meaning, range and rounding of `betCount`, `targetMultiplier`, `leftPoint` and `rightPoint`, and where to read their live limits.

- Updated dependencies [[`8d36c86`](https://github.com/SugarCasino/ts-sdks/commit/8d36c86e81813a5d48a833ce3fc6cc7103adabdd), [`269b069`](https://github.com/SugarCasino/ts-sdks/commit/269b069308b06a3a1f115434136f123aad20d0af)]:
  - @sugarcasino/sdk@1.0.0-beta.6

## 1.0.0-beta.5

### Patch Changes

- [#94](https://github.com/SugarCasino/ts-sdks/pull/94) [`ebbb10d`](https://github.com/SugarCasino/ts-sdks/commit/ebbb10dce8620dfe79722db132c065e3184b3192) - Standard game transaction summaries now include `betCount` (default `1`), so approval pages and the inspector App can show how many bets a request places.

- [#98](https://github.com/SugarCasino/ts-sdks/pull/98) [`38b3c69`](https://github.com/SugarCasino/ts-sdks/commit/38b3c69a7e491f56397d5f10a42e6aed7d5b6361) - Use the saved default network, fix the plugin manifests and remove unused tool inputs.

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

- [#93](https://github.com/SugarCasino/ts-sdks/pull/93) [`71e1bd1`](https://github.com/SugarCasino/ts-sdks/commit/71e1bd1ca88fd9b7aa02c2e6bb27128e52f4c5dd) - Restrict which URLs the server accepts and links to.

  - Reject `providerUrl` values whose host is localhost or a loopback, private, link-local or unspecified IP address.
  - Show inspector action links only for HTTPS URLs or the local wallet bridge on loopback HTTP.

- [#92](https://github.com/SugarCasino/ts-sdks/pull/92) [`b09800a`](https://github.com/SugarCasino/ts-sdks/commit/b09800a9014ed7afa6e73fe2cdeedff1ce2e177e) - Harden the local wallet bridges and launcher pages.

  - Wallet bridges accept requests only for the `127.0.0.1` address they listen on, and a login bridge rejects every request after a successful login.
  - The browser launcher page escapes `<` in the target URL so it cannot close its script element.
  - Bridge and session wallet setup timeouts above 2147483647 ms are rejected instead of expiring almost immediately.
  - Wallet failure text also drops Unicode format characters such as bidirectional overrides.
  - `sugar_login` and `sugar_logout` start `npx` from the home directory instead of the MCP client's working directory.
  - Finished approval statuses are kept for one hour, then dropped from memory. Pending and unconfirmed requests stay available.
  - One process keeps at most 8 approval, login, logout and session wallet setup pages open at once. Extra requests fail with a message explaining how to retry.
  - `--max-body-bytes` and `SUGAR_MCP_BRIDGE_MAX_BODY_BYTES` are limited to 1048576 bytes.
  - The browser launcher page is removed once the opened page reaches the local server, or after 60 seconds, so a killed process does not leave it behind.
  - Session wallet names longer than 80 characters are rejected by the setup server with a 400 error.
  - `clean` now says that it removed only the paired wallet credentials and kept session wallets, whose signing keys stay in the operating-system keychain.

- [#95](https://github.com/SugarCasino/ts-sdks/pull/95) [`2f84da6`](https://github.com/SugarCasino/ts-sdks/commit/2f84da68ac77605565cf8f9532e6dbdd424a3a32) - Pin release references and clarify the plugin manifests.

  - Pin the bundled agent skill links to a fixed `SugarCasino/agent-skills` commit for each release instead of the moving `main` branch.
  - Describe the plugin manifests accurately: the server can sign and submit transactions with a local session wallet and opens local browser pages for wallet pairing.
  - Pin README install and run examples to the exact package version instead of the moving `beta` tag.

- [#107](https://github.com/SugarCasino/ts-sdks/pull/107) [`c5fa722`](https://github.com/SugarCasino/ts-sdks/commit/c5fa722cde12c55278ee080ba199e04d677969d0) - Harden session-wallet execution, local bridges and network reads.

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

- [#105](https://github.com/SugarCasino/ts-sdks/pull/105) [`29d477b`](https://github.com/SugarCasino/ts-sdks/commit/29d477b00b7332aeaf2ccb0413906e788018be08) - Update dependencies. Tag each tool call's analytics event with the network its result reports, using the new `@posthog/mcp` `resultProperties` option, instead of inferring it from the request.
- Updated dependencies [[`7335e9b`](https://github.com/SugarCasino/ts-sdks/commit/7335e9b27f00764d75f79e5644b37a67d6174a33), [`95e0b12`](https://github.com/SugarCasino/ts-sdks/commit/95e0b128f4e8f876f904d1d8a3050ec08bf81ba7), [`bff751a`](https://github.com/SugarCasino/ts-sdks/commit/bff751a984c448e1ee28ce42e67781a45ca52d8f), [`2f84da6`](https://github.com/SugarCasino/ts-sdks/commit/2f84da68ac77605565cf8f9532e6dbdd424a3a32)]:
  - @sugarcasino/sdk@1.0.0-beta.5

## 1.0.0-beta.4

### Minor Changes

- [#87](https://github.com/SugarCasino/ts-sdks/pull/87) [`e2bfb52`](https://github.com/SugarCasino/ts-sdks/commit/e2bfb52218b36bd3e443de612b5aaf5f7522457a) - Keep local secrets off command lines and reject risky overrides.

  - Open wallet pairing, approval, logout and session-wallet setup pages through an owner-only local launcher file, so pairing state and setup tokens no longer appear on browser launcher command lines.
  - Reject `config` and `providerUrl` overrides for every `execute` request, including paired-wallet approval. Use `build` or `dry-run` to inspect a custom configuration. `providerUrl` must use HTTPS.
  - Limit provider pagination to 100 pages per tool call, resolve wallet coin metadata in small batches, and shorten on-chain coin symbols returned to the client.
  - Bound and flatten the failure text that the approval page reports through `get_execution_status`.
  - Reject oversized session setup forms, show a fixed message for invalid private keys, and clear the generated recovery phrase when setup ends.
  - Clarify that `clean` removes only the paired wallet credentials.

### Patch Changes

- Updated dependencies [[`e2bfb52`](https://github.com/SugarCasino/ts-sdks/commit/e2bfb52218b36bd3e443de612b5aaf5f7522457a)]:
  - @sugarcasino/sdk@1.0.0-beta.4

## 1.0.0-beta.3

### Major Changes

- [#73](https://github.com/SugarCasino/ts-sdks/pull/73) [`c165404`](https://github.com/SugarCasino/ts-sdks/commit/c165404e55862f6246e1f5abebc0b14d2da51dc5) - Commission reads, plans and claims now default to configured SUI. Pass the configured USDC type as coinType to retain the previous commission currency. Level-up USD rewards continue to use USDC.

- [#31](https://github.com/SugarCasino/ts-sdks/pull/31) [`c85378b`](https://github.com/SugarCasino/ts-sdks/commit/c85378b6852ebba0b0bc55ae036d5eef58bf168b) - Require a stake cap for session PvP joins and show spending more clearly.

  - Require a currency-denominated `maxStake` for session PvP joins and report the lobby stake.
  - Show the wallet contribution in standard wager summaries and the inspector.
  - Format simulated balance changes using each asset’s decimals.
  - Mark spend-capable tools as destructive in MCP discovery.

### Minor Changes

- [#32](https://github.com/SugarCasino/ts-sdks/pull/32) [`894fd61`](https://github.com/SugarCasino/ts-sdks/commit/894fd618b49d8d30d51d6f6fb3deb5903c54f5c6) - Recover wallet receipts and profile updates more reliably.

  - Retain the digest of an unconfirmed wallet submission and retry receipt lookup through the execution status tool.
  - Preserve concurrent wallet profile updates using locked atomic writes.

### Patch Changes

- [#62](https://github.com/SugarCasino/ts-sdks/pull/62) [`e26ba3b`](https://github.com/SugarCasino/ts-sdks/commit/e26ba3b8754682133cc0473a4850ff9a0fa599b8) - Apply the same JSON object check to login, approval and logout callbacks.

- [#38](https://github.com/SugarCasino/ts-sdks/pull/38) [`7f4f815`](https://github.com/SugarCasino/ts-sdks/commit/7f4f8158c36ca682fd4df1c2172c4a417ee3f442) - Validate coin metadata decimals against Sui's supported range in tool inputs.

- [#76](https://github.com/SugarCasino/ts-sdks/pull/76) [`7ea6b2c`](https://github.com/SugarCasino/ts-sdks/commit/7ea6b2cbbc44444dc0ba34cee784133d5dc4aba3) - Use labeled base units for unknown token precision in dry-run balances and events while retaining the SUI precision for gas.

- [#77](https://github.com/SugarCasino/ts-sdks/pull/77) [`85f22e9`](https://github.com/SugarCasino/ts-sdks/commit/85f22e905fef5fa8d9a8dfc514503d4a42fdbdca) - Preserve own JSON fields such as **proto** in nested game details and flattened dry-run events.

- [#39](https://github.com/SugarCasino/ts-sdks/pull/39) [`9b4db64`](https://github.com/SugarCasino/ts-sdks/commit/9b4db64b7c1159bf616d264c31bff3a629c0fc54) - Tighten paired-wallet execution checks.

  - Keep paired execution status and receipt lookup on the originating network, including when polling an unconfirmed submission.
  - Check the final transaction sender against the paired wallet before opening approval and describe the paired and session execution paths in tool discovery.

- [#64](https://github.com/SugarCasino/ts-sdks/pull/64) [`29421ee`](https://github.com/SugarCasino/ts-sdks/commit/29421ee5f8491122a8aa70f55c8e1dd70cfc4f70) - Expand numeric scientific notation before converting currency amounts to base units, including one MIST.

- [#63](https://github.com/SugarCasino/ts-sdks/pull/63) [`8f9697e`](https://github.com/SugarCasino/ts-sdks/commit/8f9697e8448d9ce09c5db02a50934682226b012c) - Route read-only game plans to the transaction view and retain game metadata routing for live parameter responses.

- [#74](https://github.com/SugarCasino/ts-sdks/pull/74) [`3eac468`](https://github.com/SugarCasino/ts-sdks/commit/3eac468d0bccb5f6056718eb64aaa09c00eefa2c) - Validate explicit Keno bet counts against the selected coin and board configuration before building or executing a transaction.

- [#61](https://github.com/SugarCasino/ts-sdks/pull/61) [`3acb821`](https://github.com/SugarCasino/ts-sdks/commit/3acb8218d2875e54b6e81bdbe4595a58c64b50a1) - Read owned NFTs through the final page. Reject missing or repeated nonterminal cursors.

- [#37](https://github.com/SugarCasino/ts-sdks/pull/37) [`8ea4ed4`](https://github.com/SugarCasino/ts-sdks/commit/8ea4ed490fe1efd584e3e296674cbc076d350989) - Expose an optional maximum NFT mint price in MIST.

- [#33](https://github.com/SugarCasino/ts-sdks/pull/33) [`fd9c838`](https://github.com/SugarCasino/ts-sdks/commit/fd9c8385160af22bd0818c16e812d95f23d840de) - Allow compatible minor and patch releases of `@posthog/mcp` and `posthog-node` when installing the MCP server.

- [#30](https://github.com/SugarCasino/ts-sdks/pull/30) [`ca6f196`](https://github.com/SugarCasino/ts-sdks/commit/ca6f19675b7d9be22b024285df563915d6bbe887) - Use the npm `beta` tag in the README install examples, because `latest` does not point to a release with the server yet.

- [#36](https://github.com/SugarCasino/ts-sdks/pull/36) [`c077100`](https://github.com/SugarCasino/ts-sdks/commit/c07710020961cbd704e8ff497b40cd778a929ae5) - Report the V2 level-up rewards claim target in referral transaction plans.

- [#84](https://github.com/SugarCasino/ts-sdks/pull/84) [`064c830`](https://github.com/SugarCasino/ts-sdks/commit/064c8307e1cf42f1ac78fcc7435bbc87b9aa6c79) - Reuse the normalized paired wallet address when tracking an unconfirmed transaction receipt.

- [#82](https://github.com/SugarCasino/ts-sdks/pull/82) [`cf9c4ef`](https://github.com/SugarCasino/ts-sdks/commit/cf9c4ef50d5c39b5399e532f7de8ee72d82129d1) - Simplify referral plans and pagination checks.

  - Resolve each referral or SweetHouse package ID once per read-only plan and reuse it in the transaction target and package metadata.
  - Share continuation cursor validation between NFT and wallet balance reads.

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

  - Validate and normalize connected wallet addresses during pairing and keep healthy profiles available when another profile is malformed.
  - Keep the empty-profile fallback when reading unrecognized connected-wallet metadata and preserve the file when a profile update is refused.
  - Recover session wallet saves interrupted between the system keychain and the local index, and use one index snapshot to list and select session wallets.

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
