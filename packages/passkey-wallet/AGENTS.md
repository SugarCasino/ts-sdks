# Passkey wallet agent instructions

`@sugarcasino/passkey-wallet` is an ESM-only, browser-only Wallet Standard wallet. Its secp256r1 key is derived from a passkey with the WebAuthn PRF extension and held as a non-extractable `WebCryptoSigner`. The [workspace instructions](../../AGENTS.md) also apply.

| Path | Contents |
| --- | --- |
| `src/wallet.ts` | `PasskeyWallet`, `registerPasskeyWallet()`, storage and Wallet Standard features |
| `src/provider.ts` | WebAuthn `create()` and `get()` with the PRF extension, bound to one relying party ID |
| `src/errors.ts` | `PasskeyWalletError` and its subclasses, the errors a user can recover from |
| `src/key.ts` | Key derivation from the PRF output (HKDF-SHA256, then a P-256 scalar) |
| `test/` | Vitest tests with a software authenticator whose PRF is HMAC-SHA256 |

## Commands

```bash
pnpm turbo run build test typecheck --filter=@sugarcasino/passkey-wallet
```

## Invariants

- `localStorage` holds only public data: the compressed public key, the credential ID and the connected flag. Never store, export or log the PRF output or the raw key. The only persisted secret is the non-extractable `CryptoKey` in IndexedDB, with an expiry of `sessionDurationMs`.
- Unlocking requires user verification (`userVerification: 'required'`). Disconnecting drops the key from memory and IndexedDB. A non-silent connect of a locked wallet asks for the passkey; a silent connect never prompts. An expired key is never used, even from memory.
- Throw a `PasskeyWalletError` subclass for every failure the user can fix (cancelled prompt, PRF unsupported, wrong passkey). Map the browser's `NotAllowedError` to `PasskeyCancelledError` with the original error as `cause`. Configuration mistakes stay plain `Error`.
- Never change `NAMESPACE`, `PRF_INPUT` or `KEY_INFO`: they define every address, pinned in `test/key.test.ts`. A new derivation needs a new storage key version and a migration plan.
- `standard:connect` never creates a passkey. It reconnects the known wallet or recovers an existing one. Only `create()` makes a new address.
- Pass `rpId` to both `navigator.credentials.create()` and `get()`. A passkey only works for its relying party ID, and changing it after launch locks users out of their funds.
- Keep the storage key and stored shape backward compatible: users rely on them to reconnect.
- A failed `localStorage` or IndexedDB operation must not fail the action: the wallet stays connected and unlocked in memory. Other tabs follow changes through the `storage` event.
