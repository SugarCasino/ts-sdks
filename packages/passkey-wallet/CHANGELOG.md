# @sugarcasino/passkey-wallet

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
