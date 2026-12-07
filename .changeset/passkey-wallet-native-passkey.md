---
'@sugarcasino/passkey-wallet': minor
---

Use Sui's native passkey signatures (SIP-9) instead of a key derived with the WebAuthn PRF extension.

- Breaking: the wallet address is now the passkey's own Sui address. Wallets created with `0.1.0-beta.0` get a new address; move funds out of the old address with that version first.
- Breaking: `sessionDurationMs`, `PasskeyPrfUnsupportedError` and `PasskeyWalletMismatchError` are removed. Every signature asks for the passkey; nothing is kept in IndexedDB.
- Opening an existing passkey asks twice to recover its public key. Pass `findAddress` to `standard:connect` (for example through dApp Kit's `connectWallet({ wallet, findAddress })`) to pick the address among the candidates of the first signature, for example the one with transactions on chain, and connect with one prompt.
