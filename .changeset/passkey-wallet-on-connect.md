---
'@sugarcasino/passkey-wallet': minor
---

**Breaking:** `onConnect` replaces `findAddress`. When connecting must find the address of an existing passkey, the wallet calls `onConnect(sign)`. `sign(message)` asks for the passkey once and signs `message` as a Sui personal message, such as a sign-in challenge. It returns the ID of the passkey the user picked and each candidate address with the signature serialized for it, so the same prompt can open the wallet and sign the user in. Return the user's address, or `null` to have the wallet ask a second time. To migrate `findAddress: find`, pass `onConnect: async (sign) => find((await sign(message)).candidates.map(({ address }) => address))`.

The new `rememberOnDisconnect` option keeps the public key and credential ID after a disconnect, so the next connect on this browser opens the same wallet without a prompt. It defaults to `false`: a disconnect still forgets the wallet.

`createPasskeyWallet()` also returns the new passkey's `credentialId`, so a server can save it with the address at sign-up.
