# @sugarcasino/sdk

## 1.0.0-beta.6

### Minor Changes

- [#110](https://github.com/SugarCasino/ts-sdks/pull/110) [`8d36c86`](https://github.com/SugarCasino/ts-sdks/commit/8d36c86e81813a5d48a833ce3fc6cc7103adabdd) - `@sugarcasino/sdk/utils` now exports `optionalOptions`, which copies options without their `undefined` fields for APIs that need absent optional fields, and `DEFAULT_CACHE_TTL_MS`, the default `cacheTtl` of 30 minutes.

### Patch Changes

- [#112](https://github.com/SugarCasino/ts-sdks/pull/112) [`269b069`](https://github.com/SugarCasino/ts-sdks/commit/269b069308b06a3a1f115434136f123aad20d0af) - Adds blank lines between top-level declarations and moves module constants to the top of their files. Behavior is unchanged.

## 1.0.0-beta.5

### Patch Changes

- [#90](https://github.com/SugarCasino/ts-sdks/pull/90) [`7335e9b`](https://github.com/SugarCasino/ts-sdks/commit/7335e9b27f00764d75f79e5644b37a67d6174a33) - Bind parsed game events to the game named by their type.

  - With `packageIds`, `parseGameEvent` and `parseSugarEvent` now read the game from the event type alone. The reported `module` no longer selects the game, a core bet result takes its game from the module of its game witness type argument (for example `coinflip::CoinFlip`), and a PvP event must be defined by the `pvp_coinflip` module.
  - Recognize the real game witness type argument of a core `BetResultEvent`, such as `coinflip::CoinFlip` or `limbo::Limbo`, instead of only a type named `Game`. With `packageIds`, the witness package must also be listed; before, it was never checked for real events.

- [#91](https://github.com/SugarCasino/ts-sdks/pull/91) [`95e0b12`](https://github.com/SugarCasino/ts-sdks/commit/95e0b128f4e8f876f904d1d8a3050ec08bf81ba7) - Reject invalid transaction inputs and failed referral reads.

  - Reject transaction amounts and bet counts that are not numbers or `bigint` with `TypeError`, and values above the Move `u64` maximum with `RangeError`.
  - Reject `view.referral` claim reads when the claim transaction cannot be built or the provider fails, instead of returning `0n`. Claims that abort during simulation still return `0n`.

- [#96](https://github.com/SugarCasino/ts-sdks/pull/96) [`bff751a`](https://github.com/SugarCasino/ts-sdks/commit/bff751a984c448e1ee28ce42e67781a45ca52d8f) - Tighten the game option types and input validation.

  - Encode bet metadata strings as hex bytes only when they are full 32-byte Sui addresses. Numbers and other strings, including hex-looking values such as `'42'`, `42` or `'0x10'`, are now written as their UTF-8 text instead of decoded hex bytes. Partner addresses and full-address metadata values are unchanged.
  - Remove the internal `config` field from the public game option types exported from `@sugarcasino/sdk/games` (`CoinflipTransactionOptions`, `KenoTransactionOptions`, `LimboTransactionOptions`, `PlinkoTransactionOptions`, `RangeTransactionOptions`, `SoccerTransactionOptions`, `WheelTransactionOptions`, `CreatePvPCoinflipTransactionOptions`, `JoinPvPCoinflipTransactionOptions` and `CancelPvPCoinflipTransactionOptions`). They now match the options accepted by `createGameBet` and the `pvpCoinflip` builders.
  - Reject typed `game_details` values that leave unread or non-canonical BCS bytes, such as a `u8` detail of `[1, 2]`, with `TypeError`, as vector details already did. String details that are not exactly one BCS string now decode as raw UTF-8, so `[1, 65, 66]` becomes `'\u0001AB'` instead of `'A'`.
  - Validate Limbo and Range inputs before building the transaction. Limbo throws `RangeError` unless `scale` is a positive safe integer and `Math.round(targetMultiplier * scale)` is above 0. Range throws `RangeError` unless the scaled points satisfy `0 <= leftPoint < rightPoint <= RANGE_POINT_LIMIT`, the bounds the contract enforces.

- [#95](https://github.com/SugarCasino/ts-sdks/pull/95) [`2f84da6`](https://github.com/SugarCasino/ts-sdks/commit/2f84da68ac77605565cf8f9532e6dbdd424a3a32) - Pin release references to fixed versions.

  - Pin the bundled agent skill links to a fixed `SugarCasino/agent-skills` commit for each release instead of the moving `main` branch.
  - Recommend an exact version instead of the moving `beta` tag for prerelease installs.

## 1.0.0-beta.4

### Minor Changes

- [#87](https://github.com/SugarCasino/ts-sdks/pull/87) [`e2bfb52`](https://github.com/SugarCasino/ts-sdks/commit/e2bfb52218b36bd3e443de612b5aaf5f7522457a) - Add an optional `packageIds` option to `parseGameEvent` and `parseSugarEvent`. When it is set, events whose type or `Game` type argument comes from another package return `null`.

## 1.0.0-beta.3

### Major Changes

- [#54](https://github.com/SugarCasino/ts-sdks/pull/54) [`5dbce4c`](https://github.com/SugarCasino/ts-sdks/commit/5dbce4c3d3c12886701812ac99bae0fa1f8eacb5) - Reject inconsistent decimals or price-info IDs for aliases of the same coin type. Configure matching metadata for intentional aliases.

### Minor Changes

- [#57](https://github.com/SugarCasino/ts-sdks/pull/57) [`8f2f9e0`](https://github.com/SugarCasino/ts-sdks/commit/8f2f9e089c912ecc90ea8d6cad33f240bc648477) - Expose cursor and continuation information from PvP lobby reads, including empty filtered pages. Default to 50 entries for cursor-only and signal-only requests.

### Patch Changes

- [#27](https://github.com/SugarCasino/ts-sdks/pull/27) [`b5dc1f6`](https://github.com/SugarCasino/ts-sdks/commit/b5dc1f656f5ed281bf2d841aff98539566d151eb) - Name the Move integer width and float mantissa precision used in decoding, and derive the vector type offset from its prefix.

- [#53](https://github.com/SugarCasino/ts-sdks/pull/53) [`28dfc83`](https://github.com/SugarCasino/ts-sdks/commit/28dfc834704abf486f671310275004d9cab3a8cd) - Share pending parameter and registry reads until settlement. A caller can cancel its own wait, and an older lookup cannot overwrite a refreshed registry entry.

- [#38](https://github.com/SugarCasino/ts-sdks/pull/38) [`7f4f815`](https://github.com/SugarCasino/ts-sdks/commit/7f4f8158c36ca682fd4df1c2172c4a417ee3f442) - Reject configured coin metadata decimals outside Sui's integer range of 0 through 255.

- [#55](https://github.com/SugarCasino/ts-sdks/pull/55) [`ef3c1d1`](https://github.com/SugarCasino/ts-sdks/commit/ef3c1d10be2d23db93be2002e5b90f18ae719436) - Resolve the game for core bet-result events from the qualified Move type argument.

- [#31](https://github.com/SugarCasino/ts-sdks/pull/31) [`c85378b`](https://github.com/SugarCasino/ts-sdks/commit/c85378b6852ebba0b0bc55ae036d5eef58bf168b) - Verify that the selected coin matches the PvP lobby currency before sourcing the join stake.

- [#50](https://github.com/SugarCasino/ts-sdks/pull/50) [`5700888`](https://github.com/SugarCasino/ts-sdks/commit/5700888cd3dc36442634afb1504362c6a6685925) - Internal cleanup of the referral views and integer coercion.

  - Share referral claim simulation and decoding between the commission and level-up reward views, preserving their zero fallback.
  - Clarify unsigned integer coercion and how PvP Coinflip lobby reads fall back to bulk object fetching.

- [#56](https://github.com/SugarCasino/ts-sdks/pull/56) [`a4b6e1b`](https://github.com/SugarCasino/ts-sdks/commit/a4b6e1bafe09c9b46884d32be3a0b7045daf22d9) - Decode the claim amount from the first simulated command while preserving the zero fallback.

- [#43](https://github.com/SugarCasino/ts-sdks/pull/43) [`eb40b43`](https://github.com/SugarCasino/ts-sdks/commit/eb40b435ec8650fe81c208f1f9322256f49a0ffd) - Reuse the validated wager for the default cash stake and clarify how `toBigInt` converts strings and numbers.

- [#52](https://github.com/SugarCasino/ts-sdks/pull/52) [`fe25e27`](https://github.com/SugarCasino/ts-sdks/commit/fe25e271ef6434ad87d6078508d9789e844217d3) - Return a synchronous data object by identity when its then property is not callable.

## 1.0.0-beta.2

### Major Changes

- [#24](https://github.com/SugarCasino/ts-sdks/pull/24) [`2574674`](https://github.com/SugarCasino/ts-sdks/commit/25746741c58d9337f2f1aeb5120e59d73c45bf10) - Require `@mysten/sui@^3.0.1`. Upgrade any Mysten packages that share the application's Sui client or transaction builder to versions that support Sui SDK 3.

### Patch Changes

- [#24](https://github.com/SugarCasino/ts-sdks/pull/24) [`2574674`](https://github.com/SugarCasino/ts-sdks/commit/25746741c58d9337f2f1aeb5120e59d73c45bf10) - Read PvP Coinflip lobby games directly from registry dynamic-field values when available. Fall back to bulk object reads when the node cannot return page values.

## 0.1.0-beta.1

### Minor Changes

- [#17](https://github.com/SugarCasino/ts-sdks/pull/17) [`adef58b`](https://github.com/SugarCasino/ts-sdks/commit/adef58b0f0bcb11ee096e186cd3752f983e5acba) - Support optional maxPrice on NFT mints and maxStake on PvP joins to cap base-unit payments at build time.

### Patch Changes

- [#16](https://github.com/SugarCasino/ts-sdks/pull/16) [`fd06a01`](https://github.com/SugarCasino/ts-sdks/commit/fd06a01d1a8ff1919f9e3196899ee79dbcc69691) - Return independent configuration snapshots from getConfig().

- [#17](https://github.com/SugarCasino/ts-sdks/pull/17) [`adef58b`](https://github.com/SugarCasino/ts-sdks/commit/adef58b0f0bcb11ee096e186cd3752f983e5acba) - Reject fractional and unsafe numeric transaction amounts. Pass bigint for larger amounts.

## 0.1.0-beta.0

### Minor Changes

- [#2](https://github.com/SugarCasino/ts-sdks/pull/2) [`4cf7ebd`](https://github.com/SugarCasino/ts-sdks/commit/4cf7ebd680f475c36f11b0a5ae129d7b39e8a8f0) - Export `SUGAR_COINS` from `@sugarcasino/sdk` and `COIN_SIDES` and `PVP_COINFLIP_ACTIONS` from `@sugarcasino/sdk/games`. Derive `SugarCoin`, `CoinSide`, and `PvPCoinflipAction` from these readonly lists so validation and iteration use the same choices as the types.

  Represent game details for a union of games as a union of their detail shapes. Accept minimal event envelopes in the event parsers and reject unsupported game identifiers before decoding.

  Treat null and undefined object contents as missing. Preserve null-prototype registries and promise rejection behavior when validating optional inputs.

### Patch Changes

- [#3](https://github.com/SugarCasino/ts-sdks/pull/3) [`514628b`](https://github.com/SugarCasino/ts-sdks/commit/514628bb3fe99d53d2ea61e137133d6756076d1b) - Publish the SDK, MCP server, and Suifrens display library under the `@sugarcasino` npm scope. Update installations and imports to `@sugarcasino/sdk`, `@sugarcasino/mcp`, and `@sugarcasino/suifrens-display-system`, including their existing subpaths.

- [#5](https://github.com/SugarCasino/ts-sdks/pull/5) [`a03386f`](https://github.com/SugarCasino/ts-sdks/commit/a03386f61f9aa4821cd8c4e3cb0166aa03206b11) - Keep refreshed game parameters cached when an earlier concurrent read resolves or rejects.
