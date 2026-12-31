# Passkey wallet agent instructions

`@sugarcasino/passkey-wallet` is an ESM-only, browser-only Wallet Standard wallet for any Sui app. Its account is a native Sui passkey (SIP-9): Mysten's `PasskeyKeypair` signs through WebAuthn, and no key exists in the page. The [workspace instructions](../../AGENTS.md) also apply.

## Commands

```bash
# Build, test and typecheck the package
pnpm turbo run build test typecheck --filter=@sugarcasino/passkey-wallet
# Demo on http://localhost:5173, served from the package source
pnpm --dir packages/passkey-wallet/demo dev
```

## Package structure

- `tsdown` builds the package into `dist/`.

| Path | Contents |
| --- | --- |
| `src/wallet/` | The Wallet Standard wallet, split as in Enoki: `PasskeyWallet`, its types, registration, the dApp Kit initializer, the `passkey-wallet:create` feature with its helpers, and `toWalletState` in `state.ts` |
| `src/provider.ts` | `WebAuthnProvider`: WebAuthn `create()` and `get()` for `PasskeyKeypair`, bound to one relying party ID, `randomChallenge()`, and `replayFirstAssertion()` that serializes one prompt for several keys |
| `src/constants.ts` | `NAMESPACE`, the prefix of the storage keys |
| `test/` | Vitest tests with a software P-256 authenticator that signs like a browser |
| `demo/` | Private Vite demo: create, connect, sign and execute on testnet |

## Public API

- Keep app-wide options flat (`clients`, `onConnect`, `rememberOnDisconnect`), WebAuthn options in `webauthn` (`rpName`, `rpId`, `promptTimeoutMs`) and wallet-list appearance in `wallet` (`name`, `icon`).
- Per-user values belong to the method that uses them, such as `create({ label })`. `onConnect` is a wallet option because the dApp Kit connect modal calls `connectWallet({ wallet })` and cannot pass connect arguments.
- Expose wallet actions beyond the Wallet Standard as `passkey-wallet:*` features with helpers that accept a `Wallet` or a `UiWallet`, as Enoki does. Keep their methods private on the class and export `PasskeyWallet` as a type only, so the helpers are the one way to call them. Never rename a feature: dApps detect the wallet by it.
- Give every new option a default that keeps the current behavior, and validate numbers in the constructor.
- Keep the package generic: no app-specific names, domains or copy in code, defaults or docs.

## Keys and storage

- The address is the native passkey address of the credential's public key. Never derive another key from the passkey.
- `localStorage` holds only public data of the connected wallet under `sui-passkey-wallet:<rpId>`: the compressed public key and the credential ID. A disconnect removes it. With `rememberOnDisconnect` it stays, marked `disconnected: true`: it then shows no accounts, and only an interactive connect reopens it.
- Keep the storage keys and stored shapes backward compatible: users rely on them to reconnect.
- A failed `localStorage` operation must not fail the action: the wallet stays connected in memory. Other tabs follow changes through the `storage` event.

## Prompts

- Every WebAuthn request requires user verification (`userVerification: 'required'`) and passes `rpId`. A passkey only works for its relying party ID, and changing it after launch locks users out of their funds.
- `standard:connect` never creates a passkey. With no connected wallet it opens the wallet of the passkey the user picks: one signature gives candidate keys, `onConnect` may sign its message with it and pick one, otherwise a second signature limited to the same credential identifies it. `onConnect` signs at most once. Only `passkey-wallet:create` makes a new address, so do not add a separate recover action. A silent connect never prompts.
- Every signature asks for the passkey of the connected credential. One prompt never approves two signatures. A queued signature checks its abort signal and the connection before it prompts.
- Run every prompt through `#queuePrompt()`: signatures, creations and connects share one queue. Never hold it while app code such as `onConnect` runs, because a prompt requested there would wait for itself.
- Overlapping `create()` calls share one promise, and so do overlapping interactive connects. All callers get the same result or the same error.

## Errors

- Throw a `PasskeyWalletError` subclass for every failure the user can fix, such as a cancelled prompt or a disconnected account. Throw `RangeError` for an option or argument outside the accepted values, `TypeError` for one of the wrong kind, and `Error` for an operational failure.
- Map the browser's `NotAllowedError` to `PasskeyCancelledError` with the original error as `cause`.
- Declare error classes empty, as in the Mysten packages. Set each `name` on the prototype as a literal, because minifiers rename classes.
- Keep `ERROR_BRAND` and `Symbol.hasInstance` on the base class, so `instanceof` works when npm or Yarn installs two copies of the package.

## Conventions

- Follow the Mysten wallet packages, such as Enoki: `mitt` from `@mysten/utils` for events and `PasskeyKeypair` from `@mysten/sui/keypairs/passkey` for passkey signatures.
- Add dependencies shared with other workspace packages to a catalog in `pnpm-workspace.yaml`: `mysten`, `cryptography`, `tooling` or `typescript`.

## Tests

- Stub WebAuthn through `navigator.credentials` with the software authenticator in `test/wallet.test.ts`, which returns real P-256 assertions so `@mysten/sui/verify` checks the signatures.
- `test/errors.test.ts` loads a second copy of `src/errors.ts` with `vi.resetModules()` to cover `instanceof` across copies.

## Documentation

- When options, prompts, errors or storage change, update the package README tables and the changeset in the same task.
- Review the `passkey-wallet` skill in `SugarCasino/agent-skills` in the same task. `skills/passkey-wallet/SKILL.md` is the published pointer to it; the release pins its URLs.
