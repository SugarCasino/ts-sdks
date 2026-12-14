---
'@sugarcasino/passkey-wallet': minor
---

The default `wallet.name` is now `Sign in with Passkey` instead of `Passkey`. dApp Kit reconnects a wallet by its name, so users connected under the old default must connect once more. Pass `wallet: { name: 'Passkey' }` to keep the old name.
