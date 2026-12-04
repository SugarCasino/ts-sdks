# `@sugarcasino/passkey-wallet`

A self-custodial Sui wallet unlocked by a passkey. It is a [Wallet Standard](https://docs.sui.io/standards/wallet-standard) wallet, so dApp Kit lists it with the other wallets.

- The wallet key is a secp256r1 key derived from the passkey with the [WebAuthn PRF extension](https://w3c.github.io/webauthn/#prf-extension). A synced passkey, in iCloud Keychain, Google Password Manager or another password manager, opens the same wallet on every device. A passkey that was lost and never synced cannot be recovered.
- By default, every signature asks for the passkey. Set `sessionDurationMs` to open a session instead: after an unlock, the key is a non-extractable WebCrypto key that the browser keeps in IndexedDB for that time and cannot export. Signatures need no prompt until it expires, even after a page reload. After that, the next signature asks for the passkey again, even if the page stayed open. A disconnect deletes the key.
- `localStorage` holds only the public key and credential ID of the connected wallet. A disconnect deletes them too, so the next user of a shared browser cannot see which wallet was used.
- During a session, a script injected into the page can sign, as it can with a zkLogin session key. Without a session, it can still open a passkey prompt, and the prompt does not show what is signed.

It runs only in the browser, in a secure context (`https://` or `localhost`), and needs a passkey with PRF support. Other passkeys fail with `PasskeyPrfUnsupportedError`.

## Installation

```bash
pnpm add @sugarcasino/passkey-wallet@beta @mysten/sui @mysten/dapp-kit-react
```

## Usage

```ts
import { createDAppKit } from '@mysten/dapp-kit-react';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { passkeyWalletInitializer } from '@sugarcasino/passkey-wallet';

const GRPC_URLS = {
	mainnet: 'https://fullnode.mainnet.sui.io:443',
	testnet: 'https://fullnode.testnet.sui.io:443',
};

const dAppKit = createDAppKit({
	networks: ['mainnet', 'testnet'],
	createClient: (network) => new SuiGrpcClient({ network, baseUrl: GRPC_URLS[network] }),
	walletInitializers: [
		passkeyWalletInitializer({ webauthn: { rpName: 'My App', rpId: 'app.example.com' } }),
	],
});
```

The initializer registers the wallet with one dApp Kit client per network. Without dApp Kit, register it yourself: `const { wallet, unregister } = registerPasskeyWallet({ clients, webauthn })` returns the wallet and a function that removes it.

| Option | Description |
| --- | --- |
| `clients` | `registerPasskeyWallet()` only: one client per supported network. They build and execute transactions. |
| `sessionDurationMs` | How long a session lasts once the passkey unlocks the wallet. Signatures need no prompt until it ends, even after a reload. Defaults to `0`: no session, every signature asks for the passkey. Use the same value on every page that shares an `rpId`: with `0`, a page deletes the session saved by the others. |
| `webauthn.rpName` | Name shown in the passkey prompts. |
| `webauthn.rpId` | Domain the passkeys are bound to. Defaults to the current hostname. See [Choose the relying party ID](#choose-the-relying-party-id). |
| `webauthn.promptTimeoutMs` | How long a passkey prompt waits for the user before failing with `PasskeyCancelledError`. Defaults to 60 seconds. Browsers may clamp it. |
| `wallet.name` | Name in wallet lists, such as the dApp Kit connect modal. Defaults to `Passkey`. dApp Kit reconnects a wallet by its name, so keep it stable. |
| `wallet.icon` | Icon in wallet lists, as a data URL. Defaults to a person with a key, the usual passkey symbol. |

### Create and connect

| Action | Call | Passkey prompts |
| --- | --- | --- |
| Create a new wallet | `await createPasskeyWallet(wallet, { label })` | 1 (2 if the authenticator cannot evaluate PRF at creation) |
| Use an existing passkey, on a new browser or after a disconnect | `await dAppKit.connectWallet({ wallet })` | 1, in the passkey picker |
| Reload the page | dApp Kit auto-connect | 0 |
| Sign | Any signing feature | 1 per signature by default. With `sessionDurationMs`, 0 while the session is valid, else 1 |

`label` names the passkey in the password manager, such as the user's email, so a user with several wallets can tell them apart. It defaults to `webauthn.rpName`.

`wallet` is the passkey wallet from dApp Kit's `useWallets()`, found with `isPasskeyWallet()`, or the `wallet` returned by `registerPasskeyWallet()`.

`standard:connect` never creates a passkey: with no connected wallet it opens the wallet of the passkey the user picks. After creating one, call `connectWallet()` so dApp Kit marks the wallet as connected:

```tsx
import { useDAppKit, useWallets } from '@mysten/dapp-kit-react';
import { createPasskeyWallet, isPasskeyWallet } from '@sugarcasino/passkey-wallet';

const dAppKit = useDAppKit();
const wallet = useWallets().find((uiWallet) => isPasskeyWallet(uiWallet));

async function createWallet(email: string) {
	await createPasskeyWallet(wallet!, { label: email });
	await dAppKit.connectWallet({ wallet: wallet! });
}

async function useExistingPasskey() {
	await dAppKit.connectWallet({ wallet: wallet! });
}
```

A disconnect forgets the wallet on this browser, so offer both creating a wallet and using an existing passkey to a disconnected user.

Connections and disconnections follow across tabs. If the browser blocks storage or IndexedDB, the wallet stays connected and unlocked until the page reloads. `unregister()` also stops following other tabs.

### Sign and execute

The wallet implements `sui:signPersonalMessage`, `sui:signTransaction` and `sui:signAndExecuteTransaction`. Use them through dApp Kit as with any other wallet. Signatures are standard secp256r1 Sui signatures, so `verifyPersonalMessageSignature()` from `@mysten/sui/verify` verifies them.

### Errors

Errors the user can recover from extend `PasskeyWalletError`:

| Error | Cause | What to show |
| --- | --- | --- |
| `PasskeyCancelledError` | The passkey prompt was closed, refused or timed out. The wallet stays connected but locked. | Offer to try again: the next action asks for the passkey. |
| `PasskeyPrfUnsupportedError` | The passkey manager does not support the PRF extension. | Suggest iCloud Keychain, Google Password Manager or another passkey manager. |
| `PasskeyWalletMismatchError` | The chosen passkey opens another wallet than the connected one. | Ask for the passkey of the connected wallet, or disconnect. |

```ts
import { PasskeyCancelledError } from '@sugarcasino/passkey-wallet';

try {
	await dAppKit.signPersonalMessage({ message });
} catch (error) {
	if (error instanceof PasskeyCancelledError) {
		// Show a retry button.
	}
}
```

Each error's `name` is its class name, so logs and error trackers show the type. `instanceof` also matches errors from another copy of the package, when npm or Yarn installs two.

## Choose the relying party ID

The browser only lets a page use an `rpId` equal to its own domain or a parent domain, so another site cannot open your users' wallets. Any page under the `rpId` can, because the derivation inputs are public: code that gets the passkey can derive the key.

- Pick the narrowest `rpId` that covers your app, such as `app.example.com` rather than `example.com`. Every subdomain of the `rpId` can ask for the passkey, and the prompt shows the same domain, so a compromised or third-party subdomain can open the wallets.
- Choose it before users hold funds. Passkeys stay bound to it, so changing it later locks users out of their wallets.
- Other origins and native apps get access only if the domain allows them, through `/.well-known/webauthn` (related origins) or app association files. Do not list origins you do not control.

## Demo

[`demo/`](demo) creates a passkey wallet or opens an existing one, signs a message, signs a transaction and executes it on testnet.

```bash
pnpm install
pnpm --dir packages/passkey-wallet/demo dev
```

Get testnet SUI for gas from the [Sui faucet](https://faucet.sui.io/).

## Documentation

The package includes [an agent skill](skills/passkey-wallet/SKILL.md) that loads full instructions from [SugarCasino/agent-skills](https://github.com/SugarCasino/agent-skills) at the commit pinned for this release. Install the full skills with `npx skills add SugarCasino/agent-skills --skill passkey-wallet`.
