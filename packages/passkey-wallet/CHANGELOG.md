# @sugarcasino/passkey-wallet

## 0.1.0-beta.5

### Minor Changes

- [#183](https://github.com/SugarCasino/ts-sdks/pull/183) [`70a17bd`](https://github.com/SugarCasino/ts-sdks/commit/70a17bdc0cc7514e51ba63b880c51ad00694d5a0) - Errors have more specific classes, with the same messages.

  - Signing with an account that is not connected throws the new `PasskeyNotConnectedError`, which extends `PasskeyWalletError`: offer to connect again.
  - An empty `clients` list, an invalid `promptTimeoutMs` and an unsupported chain throw `RangeError`.
  - `createPasskeyWallet()` throws `TypeError` for a wallet that is not a passkey wallet.

### Patch Changes

- [#184](https://github.com/SugarCasino/ts-sdks/pull/184) [`e9ea40b`](https://github.com/SugarCasino/ts-sdks/commit/e9ea40bb06877e3bca34b841b6754858a57ae54c) - Disconnecting twice keeps the wallet that `rememberOnDisconnect` remembers.

## 0.1.0-beta.4

### Minor Changes

- [#166](https://github.com/SugarCasino/ts-sdks/pull/166) [`b02486e`](https://github.com/SugarCasino/ts-sdks/commit/b02486eaf48f1e6919cc645061e44df5f2ad275c) - `createPasskeyWallet` takes `{ wallet, label }` in place of `(wallet, { label })`.

### Patch Changes

- [#167](https://github.com/SugarCasino/ts-sdks/pull/167) [`93e77eb`](https://github.com/SugarCasino/ts-sdks/commit/93e77eb63d9b5e1889dcccb5f13d69348db9c124) - Correct the `onConnect` example in the README to request the challenge before the click, and explain how to detect a transaction that failed on-chain.

- [#161](https://github.com/SugarCasino/ts-sdks/pull/161) [`c13a4a1`](https://github.com/SugarCasino/ts-sdks/commit/c13a4a127544a72c7965e5e78ec19736a7eeb49e) - Simplify how the wallet reads the passkey's credential ID, with no change to the public API.

- [#165](https://github.com/SugarCasino/ts-sdks/pull/165) [`44deb47`](https://github.com/SugarCasino/ts-sdks/commit/44deb47d18fa6e363fe41be317465dbd75a7679b) - Passkey prompts no longer overlap.

  - Creating a wallet, connecting and signing wait for each other's prompts.
  - Overlapping `createPasskeyWallet()` calls create one passkey and return the same result.
  - Overlapping connects share their prompts and call `onConnect` once.
  - Connecting while a creation is pending opens the created wallet without another prompt.

## 0.1.0-beta.3

### Patch Changes

- [#154](https://github.com/SugarCasino/ts-sdks/pull/154) [`458e3bd`](https://github.com/SugarCasino/ts-sdks/commit/458e3bd937cb6c61769fd9629d13dad406cc6173) - Raise the `@mysten/sui` peer dependency to `^3.2.0`, and update `@mysten/wallet-standard` to `^0.23.0` and `@noble/hashes` to `^2.5.1`.

- [#152](https://github.com/SugarCasino/ts-sdks/pull/152) [`f5d5fc8`](https://github.com/SugarCasino/ts-sdks/commit/f5d5fc8ed63211effd421d42f736fd96c10a8f30) - The package homepage and the skill's documentation link point to the passkey wallet guide at https://sugar.win/docs/passkey-wallet. The README and demo send users to the Sugar faucet for testnet SUI.

## 0.1.0-beta.2

### Minor Changes

- [#147](https://github.com/SugarCasino/ts-sdks/pull/147) [`61806c1`](https://github.com/SugarCasino/ts-sdks/commit/61806c1c4ee7b7afab216284d8043bd212ddc0ae) - **Breaking:** `onConnect` replaces `findAddress`. When connecting must find the address of an existing passkey, the wallet calls `onConnect(sign)`. `sign(message)` asks for the passkey once and signs `message` as a Sui personal message, such as a sign-in challenge. It returns the ID of the passkey the user picked and each candidate address with the signature serialized for it, so the same prompt can open the wallet and sign the user in. Return the user's address, or `null` to have the wallet ask a second time. To migrate `findAddress: find`, pass `onConnect: async (sign) => find((await sign(message)).candidates.map(({ address }) => address))`.

  The new `rememberOnDisconnect` option keeps the public key and credential ID after a disconnect, so the next connect on this browser opens the same wallet without a prompt. It defaults to `false`: a disconnect still forgets the wallet.

  `createPasskeyWallet()` also returns the new passkey's `credentialId`, so a server can save it with the address at sign-up.

### Patch Changes

- [#149](https://github.com/SugarCasino/ts-sdks/pull/149) [`61837cf`](https://github.com/SugarCasino/ts-sdks/commit/61837cf73288c253ad988e647aea775a9f26f48b) - The packaged skill stubs follow their skills: `sugar-mcp` drops its paired-execution notes, which the full skill's wallet reference already covers, and the `passkey-wallet` description names saving the passkey's credential ID and keeping the wallet after a disconnect.

- [#146](https://github.com/SugarCasino/ts-sdks/pull/146) [`bd9da24`](https://github.com/SugarCasino/ts-sdks/commit/bd9da24741f28c493e5674ae51e2f2d11326e865) - Publish the output of the single `build` script; the identical `build:ci` script is removed.

## 0.1.0-beta.1

### Minor Changes

- [#134](https://github.com/SugarCasino/ts-sdks/pull/134) [`46017a9`](https://github.com/SugarCasino/ts-sdks/commit/46017a942caf6ca71e9106f65bf1cdeb72aeddf4) - The default `wallet.name` is now `Sign in with Passkey` instead of `Passkey`.

- [#135](https://github.com/SugarCasino/ts-sdks/pull/135) [`3350cb8`](https://github.com/SugarCasino/ts-sdks/commit/3350cb8e6a70c53e4f65d16c5325c06e95f575ca) - Open an existing passkey with one prompt with the new `findAddress` option of `passkeyWalletInitializer()` and `registerPasskeyWallet()`. It picks the address among the candidates of the first signature, for example the one that sent transactions, and also applies to the dApp Kit connect modal. When it returns `null`, the wallet asks for the passkey a second time.

- [#125](https://github.com/SugarCasino/ts-sdks/pull/125) [`6dc63ae`](https://github.com/SugarCasino/ts-sdks/commit/6dc63ae78bab12b2c56e8b6b41a84a0061f106b6) - Use Sui's native passkey signatures (SIP-9) instead of a key derived with the WebAuthn PRF extension.

  - Breaking: the wallet address is now the passkey's own Sui address. The same passkey opens a different wallet than with `0.1.0-beta.0`.
  - Breaking: `sessionDurationMs`, `PasskeyPrfUnsupportedError` and `PasskeyWalletMismatchError` are removed. Every signature asks for the passkey; nothing is kept in IndexedDB.
  - Opening an existing passkey asks twice to recover its public key.

- [#122](https://github.com/SugarCasino/ts-sdks/pull/122) [`c00d612`](https://github.com/SugarCasino/ts-sdks/commit/c00d6120097eb37bad39904c57515fae0b39f12b) - Ask for the passkey at every signature by default.

  - `sessionDurationMs` now defaults to `0`, which keeps no session. Concurrent signatures queue, so each gets its own prompt. Set it, for example to 7 days, to keep the unlocked key in IndexedDB so signatures need no prompt until it expires, even after a reload.
  - `0` no longer keeps the key in memory until the next reload. A key saved by an earlier session is deleted when sessions are off.

### Patch Changes

- [#128](https://github.com/SugarCasino/ts-sdks/pull/128) [`b876785`](https://github.com/SugarCasino/ts-sdks/commit/b87678537e6a08c9a0a95f61cc07984345c6522f) - Raise the `@mysten/sui` peer dependency to `^3.1.2` and update the Mysten wallet dependencies.

## 0.1.0-beta.0

### Minor Changes

- [#114](https://github.com/SugarCasino/ts-sdks/pull/114) [`9bd06f7`](https://github.com/SugarCasino/ts-sdks/commit/9bd06f7d76ca7b6452202eadd9da844d2e95ddb2) - Add a Wallet Standard wallet unlocked by a passkey.

  - `passkeyWalletInitializer()`, for dApp Kit's `walletInitializers`, and `registerPasskeyWallet()` register the wallet. Its secp256r1 key is derived with the WebAuthn PRF extension, so a synced passkey opens the same wallet on every device.
  - The unlocked key is a non-extractable WebCrypto key kept in IndexedDB for `sessionDurationMs` (7 days by default, `0` for memory only). It signs personal messages and transactions and executes them without further prompts, even after a reload. An expired key asks again at the next signature.
  - Connecting with no wallet opens the wallet of the passkey the user picks. A disconnect forgets the wallet on this browser, reconnecting asks for the passkey once, and connection changes follow across tabs. `localStorage` holds only the public key and credential ID.
  - `webauthn.promptTimeoutMs` (60 seconds by default) sets how long a passkey prompt waits, `createPasskeyWallet(wallet, { label })` creates a passkey and names it in the password manager, and `wallet.name` and `wallet.icon` set how the wallet appears in wallet lists.
  - `isPasskeyWallet()` finds the wallet in dApp Kit's wallet list. Recoverable failures throw `PasskeyCancelledError`, `PasskeyPrfUnsupportedError` or `PasskeyWalletMismatchError`, all extending `PasskeyWalletError`.
  - Ship `skills/passkey-wallet/SKILL.md`, an agent skill entrypoint that loads the `passkey-wallet` skill from `SugarCasino/agent-skills`.
