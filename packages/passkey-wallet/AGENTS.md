# Passkey wallet agent instructions

`@sugarcasino/passkey-wallet` is an ESM-only, browser-only Wallet Standard wallet for any Sui app. Its secp256r1 key is derived from a passkey with the WebAuthn PRF extension and held as a non-extractable `WebCryptoSigner`. The [workspace instructions](../../AGENTS.md) also apply.

## Package structure

- `tsdown` builds the package into `packages/passkey-wallet/dist/`.

| Path | Contents |
| --- | --- |
| `packages/passkey-wallet/src/wallet/wallet.ts` | `PasskeyWallet`: sessions, storage and Wallet Standard features |
| `packages/passkey-wallet/src/wallet/types.ts` | `PasskeyWalletOptions` and the internal state, session and event types |
| `packages/passkey-wallet/src/wallet/register.ts` | `registerPasskeyWallet()` |
| `packages/passkey-wallet/src/wallet/initializer.ts` | `passkeyWalletInitializer()` for dApp Kit's `walletInitializers` |
| `packages/passkey-wallet/src/wallet/features.ts` | `passkey-wallet:create` Wallet Standard feature |
| `packages/passkey-wallet/src/wallet/utils.ts` | `isPasskeyWallet()` and `createPasskeyWallet()` for a `Wallet` or a dApp Kit `UiWallet` |
| `packages/passkey-wallet/src/provider.ts` | WebAuthn `create()` and `get()` with the PRF extension, bound to one relying party ID |
| `packages/passkey-wallet/src/key.ts` | Key derivation from the PRF output (HKDF-SHA256, then a P-256 scalar) |
| `packages/passkey-wallet/src/errors.ts` | `PasskeyWalletError` and its subclasses, the errors a user can recover from |
| `packages/passkey-wallet/src/constants.ts` | `NAMESPACE`, the prefix of the derivation inputs and storage keys |
| `packages/passkey-wallet/test/` | Vitest tests with a software authenticator whose PRF is HMAC-SHA256 |
| `packages/passkey-wallet/demo/` | Private Vite demo: create, connect, sign and execute on testnet |

## Commands

```bash
# Build, test and typecheck the package
pnpm turbo run build test typecheck --filter=@sugarcasino/passkey-wallet
# Demo on http://localhost:5173, served from the package source
pnpm --dir packages/passkey-wallet/demo dev
```

## Public API

- Keep app-wide options flat (`clients`, `sessionDurationMs`), WebAuthn options in `webauthn` (`rpName`, `rpId`, `promptTimeoutMs`) and wallet-list appearance in `wallet` (`name`, `icon`).
- Per-user values belong to the method that uses them, such as `create({ label })`.
- Expose wallet actions beyond the Wallet Standard as `passkey-wallet:*` features with helpers that accept a `Wallet` or a `UiWallet`, as Enoki does. Keep their methods private on the class and export `PasskeyWallet` as a type only, so the helpers are the one way to call them. Never rename a feature: dApps detect the wallet by it.
- Give every new option a default that keeps the current behavior, and validate numbers in the constructor.
- Keep the package generic: no app-specific names, domains or copy in code, defaults or docs.

## Key derivation and storage

- Never change `NAMESPACE`, `PRF_INPUT` or `KEY_INFO`: they define every address, pinned in `test/key.test.ts`. A new derivation needs a new storage key version and a migration plan.
- `localStorage` holds only public data of the connected wallet: the compressed public key and the credential ID. A disconnect removes it. Never store, export or log the PRF output or the raw key.
- The only persisted secret is the non-extractable `CryptoKey` in IndexedDB, with an expiry of `sessionDurationMs`.
- Keep the storage keys and stored shapes backward compatible: users rely on them to reconnect.
- A failed `localStorage` or IndexedDB operation must not fail the action: the wallet stays connected and unlocked in memory. Other tabs follow changes through the `storage` event.

## Sessions and prompts

- Unlocking requires user verification (`userVerification: 'required'`).
- Pass `rpId` to both `navigator.credentials.create()` and `get()`. A passkey only works for its relying party ID, and changing it after launch locks users out of their funds.
- `standard:connect` never creates a passkey. With no connected wallet it opens the wallet of the passkey the user picks. Only `passkey-wallet:create` makes a new address, so do not add a separate recover action.
- A connected wallet asks for the passkey only at the first signature after its session expires. A silent connect never prompts.
- An expired key is never used, even from memory. Disconnecting drops the key from memory and IndexedDB and the record from `localStorage`.
- Concurrent signatures share one prompt.

## Errors

- Throw a `PasskeyWalletError` subclass for every failure the user can fix: cancelled prompt, PRF unsupported, wrong passkey. Configuration mistakes stay plain `Error`.
- Map the browser's `NotAllowedError` to `PasskeyCancelledError` with the original error as `cause`.
- Declare error classes empty, as in the Mysten packages. Set each `name` on the prototype as a literal, because minifiers rename classes.
- Keep `ERROR_BRAND` and `Symbol.hasInstance` on the base class, so `instanceof` works when npm or Yarn installs two copies of the package.

## Conventions

- Follow the Mysten wallet packages, such as Enoki: `mitt` from `@mysten/utils` for events, `WebCryptoSigner` for non-extractable keys and `base64urlnopad` from `@scure/base`.
- Add dependencies shared with other workspace packages to a catalog in `pnpm-workspace.yaml`: `mysten`, `cryptography` or `tooling`.

## Tests

- Stub WebAuthn through `navigator.credentials` and mock `idb-keyval` with an in-memory `Map`.
- Keep the pinned address in `test/key.test.ts`. Update it only with a planned derivation change.
- `test/errors.test.ts` loads a second copy of `src/errors.ts` with `vi.resetModules()` to cover `instanceof` across copies.

## Documentation

- When options, prompts, errors or storage change, update the package README tables and the changeset in the same task.
- Review the `passkey-wallet` skill in `SugarCasino/agent-skills` in the same task. `skills/passkey-wallet/SKILL.md` is the published pointer to it; the release pins its URLs.
