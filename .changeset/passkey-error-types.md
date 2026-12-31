---
'@sugarcasino/passkey-wallet': minor
---

Errors have more specific classes, with the same messages.

- Signing with an account that is not connected throws the new `PasskeyNotConnectedError`, which extends `PasskeyWalletError`: offer to connect again.
- An empty `clients` list, an invalid `promptTimeoutMs` and an unsupported chain throw `RangeError`.
- `createPasskeyWallet()` throws `TypeError` for a wallet that is not a passkey wallet.
