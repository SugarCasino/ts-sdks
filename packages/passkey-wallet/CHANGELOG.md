# @sugarcasino/passkey-wallet

## 0.1.0-beta.0

### Minor Changes

- [#114](https://github.com/SugarCasino/ts-sdks/pull/114) [`9bd06f7`](https://github.com/SugarCasino/ts-sdks/commit/9bd06f7d76ca7b6452202eadd9da844d2e95ddb2) - Add a Wallet Standard wallet unlocked by a passkey.

  - `passkeyWalletInitializer()`, for dApp Kit's `walletInitializers`, and `registerPasskeyWallet()` register the wallet. Its secp256r1 key is derived with the WebAuthn PRF extension, so a synced passkey opens the same wallet on every device.
  - The unlocked key is a non-extractable WebCrypto key kept in IndexedDB for `sessionDurationMs` (7 days by default, `0` for memory only). It signs personal messages and transactions and executes them without further prompts, even after a reload. An expired key asks again at the next signature.
  - Connecting with no wallet opens the wallet of the passkey the user picks. A disconnect forgets the wallet on this browser, reconnecting asks for the passkey once, and connection changes follow across tabs. `localStorage` holds only the public key and credential ID.
  - `webauthn.promptTimeoutMs` (60 seconds by default) sets how long a passkey prompt waits, `createPasskeyWallet(wallet, { label })` creates a passkey and names it in the password manager, and `wallet.name` and `wallet.icon` set how the wallet appears in wallet lists.
  - `isPasskeyWallet()` finds the wallet in dApp Kit's wallet list. Recoverable failures throw `PasskeyCancelledError`, `PasskeyPrfUnsupportedError` or `PasskeyWalletMismatchError`, all extending `PasskeyWalletError`.
  - Ship `skills/passkey-wallet/SKILL.md`, an agent skill entrypoint that loads the `passkey-wallet` skill from `SugarCasino/agent-skills`.
