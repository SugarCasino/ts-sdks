---
'@sugarcasino/passkey-wallet': minor
---

Open an existing passkey with one prompt with the new `findAddress` option of `passkeyWalletInitializer()` and `registerPasskeyWallet()`. It picks the address among the candidates of the first signature, for example the one that sent transactions, and also applies to the dApp Kit connect modal. When it returns `null`, the wallet asks for the passkey a second time.
