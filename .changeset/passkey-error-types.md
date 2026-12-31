---
'@sugarcasino/passkey-wallet': patch
---

Invalid arguments throw a more specific error class, with the same messages.

- An empty `clients` list, an invalid `promptTimeoutMs` and an unsupported chain throw `RangeError`.
- `createPasskeyWallet()` throws `TypeError` for a wallet that is not a passkey wallet.
