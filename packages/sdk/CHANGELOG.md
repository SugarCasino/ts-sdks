# @sugarcasino/sdk

## 1.0.0-beta.12

### Minor Changes

- [#184](https://github.com/SugarCasino/ts-sdks/pull/184) [`e9ea40b`](https://github.com/SugarCasino/ts-sdks/commit/e9ea40bb06877e3bca34b841b6754858a57ae54c) - Invalid values throw instead of falling back to a default.

  - Coinflip and PvP Coinflip bets throw `RangeError` for a `side` other than `heads` or `tails`, which used to bet on heads.
  - `getGameParameters()` and `parseGameDetails()` throw `RangeError` for an unsupported game.
  - `fromMoveI64()` throws `TypeError` for invalid `bits` instead of returning `0`.
  - `getPlaySession()` returns the active or paused session of a key when the key also has an older, expired one.

- [#186](https://github.com/SugarCasino/ts-sdks/pull/186) [`fdb914d`](https://github.com/SugarCasino/ts-sdks/commit/fdb914d2742ebd8d782548115dbc9975d6dd7c8e) - Export the types that applications had to derive from the client.

  - `@sugarcasino/sdk`: `SugarConfig`, `SugarConfigOverrides`, `SugarExtensionOptions`, and the option types of the NFT, SweetHouse and referral transactions.
  - `@sugarcasino/sdk/games`: `GameParameters`, `GetGameParametersOptions` and `PvPCoinflipLobbyGame`.
  - `@sugarcasino/sdk/utils`: `SugarEvent`.

### Patch Changes

- [#181](https://github.com/SugarCasino/ts-sdks/pull/181) [`cbacc2a`](https://github.com/SugarCasino/ts-sdks/commit/cbacc2acdeb63be0561b79ea470886b8bd1e8b31) - Internal type organization only, with no change to the public API.

- [#183](https://github.com/SugarCasino/ts-sdks/pull/183) [`70a17bd`](https://github.com/SugarCasino/ts-sdks/commit/70a17bdc0cc7514e51ba63b880c51ad00694d5a0) - A play session bet throws `RangeError` instead of `Error` when the session has no allowance for the coin type.

- [#178](https://github.com/SugarCasino/ts-sdks/pull/178) [`13790b1`](https://github.com/SugarCasino/ts-sdks/commit/13790b111b0ff7d8477c4f68b861858734bc098e) - Internal types only, with no change to the published code.

- [#190](https://github.com/SugarCasino/ts-sdks/pull/190) [`5caed25`](https://github.com/SugarCasino/ts-sdks/commit/5caed254a31ebb0da6b48dc41c960cfa587b7b6e) - The README lists the errors thrown for an invalid coin side, an unsupported game and an invalid Move `i64`, corrects how `getPlaySession` finds a paused session, and no longer describes internals.

- [#175](https://github.com/SugarCasino/ts-sdks/pull/175) [`39ecadd`](https://github.com/SugarCasino/ts-sdks/commit/39ecaddd01c15e5678d0243e0067be30ac58d07d) - Tests only, with no change to the published code.

## 1.0.0-beta.11

### Minor Changes

- [#166](https://github.com/SugarCasino/ts-sdks/pull/166) [`b02486e`](https://github.com/SugarCasino/ts-sdks/commit/b02486eaf48f1e6919cc645061e44df5f2ad275c) - `parseGameEvent` and `parseSugarEvent` take `{ event, packageIds }` in place of `(event, { packageIds })`.

### Patch Changes

- [#162](https://github.com/SugarCasino/ts-sdks/pull/162) [`57c9756`](https://github.com/SugarCasino/ts-sdks/commit/57c975634ca877e0d5cb87acfca66277214f6454) - Simplify the internal helpers and transaction builders, with no change to the public API or the resulting transactions.

- [#167](https://github.com/SugarCasino/ts-sdks/pull/167) [`93e77eb`](https://github.com/SugarCasino/ts-sdks/commit/93e77eb63d9b5e1889dcccb5f13d69348db9c124) - Correct the README: working testnet coin types, a typechecking `parseSugarEvent` example, and the missing options, exports and errors. Explain `useGasCoin: false` for sponsored transactions and check for failed session bets.

## 1.0.0-beta.10

### Patch Changes

- [#154](https://github.com/SugarCasino/ts-sdks/pull/154) [`458e3bd`](https://github.com/SugarCasino/ts-sdks/commit/458e3bd937cb6c61769fd9629d13dad406cc6173) - Raise the `@mysten/sui` peer dependency to `^3.2.0` and update `@noble/hashes` to `^2.5.1`.

- [#155](https://github.com/SugarCasino/ts-sdks/pull/155) [`30b548c`](https://github.com/SugarCasino/ts-sdks/commit/30b548ce3b34ec87c0a6e68070dab37c609b524c) - Use the upgraded Pyth SUI and USDC price objects on mainnet, as the mainnet contracts require.

## 1.0.0-beta.9

### Patch Changes

- [#150](https://github.com/SugarCasino/ts-sdks/pull/150) [`dabeff4`](https://github.com/SugarCasino/ts-sdks/commit/dabeff47bd26a2cb0f0a257e4e7e0231bcf8acc2) - The READMEs match the published packages: the SDK lists its play-session types and the `NftV1Factory` and `NftV1` decoders, and the codemod no longer waits for its beta.

## 1.0.0-beta.8

### Patch Changes

- [#146](https://github.com/SugarCasino/ts-sdks/pull/146) [`bd9da24`](https://github.com/SugarCasino/ts-sdks/commit/bd9da24741f28c493e5674ae51e2f2d11326e865) - Build from the committed contract bindings: the package build no longer regenerates them.

## 1.0.0-beta.7

### Major Changes

- [#130](https://github.com/SugarCasino/ts-sdks/pull/130) [`3e2359c`](https://github.com/SugarCasino/ts-sdks/commit/3e2359c5d9d8eb9b5eefe7dde2043c523978b1c5) - Play sessions apply the security audit's limits on the client.

  - `tx.playSession.open` defaults `expiresAtMs` to 30 days from now and throws `RangeError` for an expiry in the past or more than 90 days ahead, which `play_session` refuses.
  - `tx.playSession.open` throws `RangeError` for more than eight pinned pairs, the partner included, or a pinned value above 64 bytes.
  - `tx.playSession.open` throws `TypeError` for a pinned `metadata` key that is not 1 to 64 of `a-z`, `0-9` and `_`.
  - `tx.playSession.open` throws `TypeError` for the pinned key `play_session`: every session bet now carries `play_session = "1"`, after the pinned pairs.
  - `getPlaySessionAllowances` returns a `status` per allowance: `expired` (from one minute before the expiry), `limit-reached`, `paused` (spender `0x0`) or `active`, in that order. The `PlaySessionAllowance` type requires it.
  - `getPlaySessionAllowances` and `getPlaySession` reject when an allowance cannot be read, instead of leaving it out: only a deleted or missing allowance is skipped.
  - `tx.playSession.open` throws `RangeError` for a coin type outside the configured coins.
  - `tx.playSession.open` takes `allowanceName` instead of `name`: `play_session` binds the terms to the allowances carrying it. It must start with the session address without `0x`; the default adds 32 random lowercase hex characters per opening. Another name or one above 128 bytes throws `RangeError`. Pass a different name to every opening of an owner.
  - `tx.playSession.pause` and `tx.playSession.resume` let the owner pause a session and give the same session key its paused allowances back. `end` from the session key now pauses: it accepts only allowances the key still holds, and an empty `allowances` sends only the `refund`.
  - `getPlaySession` also finds a paused session, and `FoundPlaySession.allowances` are full `PlaySessionAllowance` entries with their `status`.

### Minor Changes

- [#139](https://github.com/SugarCasino/ts-sdks/pull/139) [`fa9a903`](https://github.com/SugarCasino/ts-sdks/commit/fa9a9035925f0be1c6dc02c03d0a707e69911414) - Export `GAME_SETTINGS` from `@sugarcasino/sdk/games` and the `SugarPackage` type from the package root.

- [#143](https://github.com/SugarCasino/ts-sdks/pull/143) [`2298df2`](https://github.com/SugarCasino/ts-sdks/commit/2298df2570bee7a76482fa413c291cfe38ff8d26) - Add `parseBetResultGame` to `@sugarcasino/sdk/utils`: it reads the game of a `BetResultEvent` and the ID of the package that defines it from the event type alone. `parseGameEvent` and `parseSugarEvent` now read the witness only from the first type argument and only when its module is a Sugar game.

- [#126](https://github.com/SugarCasino/ts-sdks/pull/126) [`95ef05e`](https://github.com/SugarCasino/ts-sdks/commit/95ef05e31540947743eedd929cffe3cd763731b6) - Add play sessions, which let a session key place standard game bets without a wallet prompt.

  - `client.sugar.tx.playSession.open` builds the owner's opening: it revokes earlier sessions, opens the session's terms and issues one native Sui allowance per coin to the session key, moving the owner's coin objects into the address balance that session stakes draw from (or the `deposit` amount) and optionally funding the session key's gas. A session expires after one day unless `expiresAtMs` says otherwise, and `name` labels it, for example with the device.
  - `createGameBet({ ..., session })` builds a bet signed by the session key. `session` is the session key's address with what `getPlaySession` returned; the bet uses the allowance of its coin type. The stake comes from the owner's address balance through the allowance and the game pays the owner.
  - `client.sugar.tx.playSession.end` and `revoke` stop a session from the session key or from the owner's wallet.
  - `client.sugar.getPlaySessionAllowances` reads the owner's allowances. `getPlaySession({ owner, session })` finds a live session from the owner and the session key alone, right after the opening or after a reload.
  - Play sessions have default ids on testnet. They are not published on mainnet.

### Patch Changes

- [#128](https://github.com/SugarCasino/ts-sdks/pull/128) [`b876785`](https://github.com/SugarCasino/ts-sdks/commit/b87678537e6a08c9a0a95f61cc07984345c6522f) - Raise the `@mysten/sui` peer dependency to `^3.1.2`.

- [#138](https://github.com/SugarCasino/ts-sdks/pull/138) [`dfc176e`](https://github.com/SugarCasino/ts-sdks/commit/dfc176e35b2becb3f902d9aa45674dafe8dccd36) - The README installs `@sugarcasino/sdk@beta`, because npm `latest` has no usable release yet, and the bundled `sugar-sdk` skill points agents to the play sessions guide and no longer links a missing references folder.

- [#132](https://github.com/SugarCasino/ts-sdks/pull/132) [`7669dad`](https://github.com/SugarCasino/ts-sdks/commit/7669dad2f9866a2b14b82bf954648fb338b9e874) - Play session bets throw `RangeError` for a `metadata` value above 64 encoded bytes, which `play_session` refuses.

## 1.0.0-beta.6

### Minor Changes

- [#110](https://github.com/SugarCasino/ts-sdks/pull/110) [`8d36c86`](https://github.com/SugarCasino/ts-sdks/commit/8d36c86e81813a5d48a833ce3fc6cc7103adabdd) - `@sugarcasino/sdk/utils` exports `optionalOptions`, which copies options without their `undefined` fields, and `DEFAULT_CACHE_TTL_MS`, the default `cacheTtl` of 30 minutes.

### Patch Changes

- [#112](https://github.com/SugarCasino/ts-sdks/pull/112) [`269b069`](https://github.com/SugarCasino/ts-sdks/commit/269b069308b06a3a1f115434136f123aad20d0af) - Formatting only: blank lines between top-level declarations and module constants at the top of their files.

## 1.0.0-beta.5

### Patch Changes

- [#90](https://github.com/SugarCasino/ts-sdks/pull/90) [`7335e9b`](https://github.com/SugarCasino/ts-sdks/commit/7335e9b27f00764d75f79e5644b37a67d6174a33) - Bind parsed game events to the game named by their type.

  - With `packageIds`, `parseGameEvent` and `parseSugarEvent` read the game from the event type alone, not the reported `module`. A core bet result takes its game from the module of its witness type argument (for example `coinflip::CoinFlip`), and a PvP event must come from the `pvp_coinflip` module.
  - A core `BetResultEvent` is recognized with its real witness type argument, such as `coinflip::CoinFlip` or `limbo::Limbo`, not only a type named `Game`. With `packageIds`, the witness package must also be listed; it was previously never checked for real events.

- [#91](https://github.com/SugarCasino/ts-sdks/pull/91) [`95e0b12`](https://github.com/SugarCasino/ts-sdks/commit/95e0b128f4e8f876f904d1d8a3050ec08bf81ba7) - Reject invalid transaction inputs and failed referral reads.

  - Transaction amounts and bet counts throw `TypeError` unless they are numbers or `bigint`, and `RangeError` above the Move `u64` maximum.
  - `view.referral` claim reads reject when the claim transaction cannot be built or the provider fails, instead of returning `0n`. Claims that abort in simulation still return `0n`.

- [#96](https://github.com/SugarCasino/ts-sdks/pull/96) [`bff751a`](https://github.com/SugarCasino/ts-sdks/commit/bff751a984c448e1ee28ce42e67781a45ca52d8f) - Tighten the game option types and input validation.

  - Bet metadata strings are encoded as hex bytes only when they are full 32-byte Sui addresses. Other values, including hex-looking `'42'`, `42` or `'0x10'`, are written as UTF-8 text. Partner addresses and full-address values are unchanged.
  - The public game option types in `@sugarcasino/sdk/games` (`CoinflipTransactionOptions`, `KenoTransactionOptions`, `LimboTransactionOptions`, `PlinkoTransactionOptions`, `RangeTransactionOptions`, `SoccerTransactionOptions`, `WheelTransactionOptions`, `CreatePvPCoinflipTransactionOptions`, `JoinPvPCoinflipTransactionOptions` and `CancelPvPCoinflipTransactionOptions`) drop the internal `config` field and match what `createGameBet` and the `pvpCoinflip` builders accept.
  - Typed `game_details` values that leave unread or non-canonical BCS bytes, such as a `u8` detail of `[1, 2]`, throw `TypeError`, as vector details already did. String details that are not exactly one BCS string decode as raw UTF-8, so `[1, 65, 66]` becomes `'\u0001AB'` instead of `'A'`.
  - Limbo and Range inputs are validated before the transaction is built. Limbo throws `RangeError` unless `scale` is a positive safe integer and `Math.round(targetMultiplier * scale)` is above 0. Range throws `RangeError` unless the scaled points satisfy `0 <= leftPoint < rightPoint <= RANGE_POINT_LIMIT`, as the contract enforces.

- [#95](https://github.com/SugarCasino/ts-sdks/pull/95) [`2f84da6`](https://github.com/SugarCasino/ts-sdks/commit/2f84da68ac77605565cf8f9532e6dbdd424a3a32) - Pin release references.

  - Bundled agent skill links point to a fixed `SugarCasino/agent-skills` commit per release instead of the moving `main` branch.
  - Prerelease install instructions use an exact version instead of the moving `beta` tag.

## 1.0.0-beta.4

### Minor Changes

- [#87](https://github.com/SugarCasino/ts-sdks/pull/87) [`e2bfb52`](https://github.com/SugarCasino/ts-sdks/commit/e2bfb52218b36bd3e443de612b5aaf5f7522457a) - Add an optional `packageIds` option to `parseGameEvent` and `parseSugarEvent`: events whose type or `Game` type argument comes from another package return `null`.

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

  - The commission and level-up reward views share claim simulation and decoding, keeping their zero fallback.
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
