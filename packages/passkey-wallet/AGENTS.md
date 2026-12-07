# Passkey wallet agent instructions

`@sugarcasino/passkey-wallet` is an ESM-only, browser-only Wallet Standard wallet for any Sui app. Its secp256r1 key is derived from a passkey with the WebAuthn PRF extension and held as a non-extractable `WebCryptoSigner`, on a wallet origin apart from the dApp. The dApp side only asks for signatures. The [workspace instructions](../../AGENTS.md) also apply.

## Commands

```bash
# Build, test and typecheck the package
pnpm turbo run build test typecheck --filter=@sugarcasino/passkey-wallet
# Demo app on http://localhost:5173 and its wallet host on http://localhost:5174, from the package source
pnpm --dir packages/passkey-wallet/demo dev
pnpm --dir packages/passkey-wallet/demo dev:host
```

## Package structure

- `tsdown` builds the package into `dist/`.

| Path | Contents |
| --- | --- |
| `src/wallet/` | The dApp side, split as in Enoki: `PasskeyWallet` (hidden frame first, `window-wallet-core` popup when the user must approve), the connection token (`connection.ts`), the wallet window (`popup.ts`), its types, registration, the dApp Kit initializer and the `passkey-wallet:create` feature with its helpers |
| `src/host/` | The wallet page: `createPasskeyWalletHost()` (passkey, key and session), the `<passkey-wallet-host>` Lit element (`./host/element`, its inner elements in `internal/` and their styles in `styles/`), the `PasskeyWalletHost` React wrapper (`./host/react`) and the frame protocol |
| `src/provider.ts` | WebAuthn `create()` and `get()` with the PRF extension, bound to one relying party ID |
| `src/key.ts` | Key derivation from the PRF output (HKDF-SHA256, then a P-256 scalar) |
| `src/constants.ts` | `NAMESPACE`, the prefix of the derivation inputs and storage keys |
| `test/` | Vitest tests with a software authenticator whose PRF is HMAC-SHA256 |
| `demo/` | Private Vite demo: create, connect, sign and execute on testnet |

## Public API

- dApp side: app-wide options flat (`clients`), the wallet page in `host` (`url`, `appName`, `appIcon`) and wallet-list appearance in `wallet` (`name`, `icon`). Wallet page: flat `allowedOrigins`, `policy`, `sessionDurationMs`, `icon` (React only), and WebAuthn options in `webauthn` (`rpName`, `rpId`, `promptTimeoutMs`).
- Never derive or hold the key on the dApp origin. Everything that touches the passkey or the key belongs in `src/host/`.
- Per-user values belong to the method that uses them, such as `create({ label })`.
- Expose wallet actions beyond the Wallet Standard as `passkey-wallet:*` features with helpers that accept a `Wallet` or a `UiWallet`, as Enoki does. Keep their methods private on the class and export `PasskeyWallet` as a type only, so the helpers are the one way to call them. Never rename a feature: dApps detect the wallet by it.
- Give every new option a default that keeps the current behavior, and validate numbers in the constructor.
- Keep the package generic: no app-specific names, domains or copy in code, defaults or docs.

## Key derivation and storage

- Never change `NAMESPACE`, `PRF_INPUT` or `KEY_INFO`: they define every address, pinned in `test/key.test.ts`. A new derivation needs a new storage key version and a migration plan.
- On the wallet origin, `localStorage` holds only public data of the wallet: the compressed public key and the credential ID. The only persisted secrets are the non-extractable session `CryptoKey`, with an expiry of `sessionDurationMs`, and the non-extractable HMAC key that signs connection tokens. Never store, export or log the PRF output or the raw key.
- On the dApp origin, `localStorage` holds only the connection token. A disconnect removes it and ends the session on the wallet origin.
- Keep the storage keys and stored shapes backward compatible: users rely on them to reconnect.
- A failed `localStorage` or IndexedDB operation must not fail the action.

## Sessions and prompts

- Unlocking requires user verification (`userVerification: 'required'`).
- Pass `rpId` to both `navigator.credentials.create()` and `get()`. A passkey only works for its relying party ID, and changing it after launch locks users out of their funds.
- `standard:connect` never creates a passkey. With no connected wallet it opens the wallet of the passkey the user picks. Only `passkey-wallet:create` makes a new address, so do not add a separate recover action.
- Every popup prompt follows a click in the popup, and one approval signs one request. A silent connect never prompts.
- With the default `sessionDurationMs` of `0`, every signature opens the popup. An expired session key is never used.

## Wallet host

- The host must never run on an origin in `allowedOrigins`, and `policy` stays required whenever `sessionDurationMs` is more than `0`: both keep the key away from the dApp's scripts. Without sessions, a missing `policy` refuses every silent signature.
- The frame signs only with an unexpired session and when `policy` allows it. Everything else answers `approval-required`, so the dApp opens the popup.
- A popup answer goes only to the request's `appUrl`, through `window-wallet-core`. Check its origin against `allowedOrigins` before showing anything.

## Errors

- Throw a `PasskeyWalletError` subclass for every failure the user can fix: cancelled prompt or popup, PRF unsupported, wrong passkey, blocked popup. Configuration mistakes stay plain `Error`.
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
