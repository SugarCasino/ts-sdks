# `@sugarcasino/passkey-wallet`

A self-custodial Sui wallet whose account is a [native Sui passkey](https://docs.sui.io/develop/cryptography/passkeys). It is a [Wallet Standard](https://docs.sui.io/standards/wallet-standard) wallet, so dApp Kit lists it with the other wallets.

- The passkey's own secp256r1 key is the wallet key and the passkey signs every transaction, as defined by [SIP-9](https://github.com/sui-foundation/sips/blob/main/sips/sip-9.md). No key ever exists in the page. A synced passkey, in iCloud Keychain, Google Password Manager or another password manager, opens the same wallet on every device. A passkey that was lost and never synced cannot be recovered.
- Every signature asks for the passkey. A script injected into the page can open a passkey prompt, and the prompt does not show what is signed.
- `localStorage` holds only the public key and credential ID of the connected wallet. A disconnect deletes them, so the next user of a shared browser cannot see which wallet was used.

It runs only in the browser, in a secure context (`https://` or `localhost`), and needs a passkey that supports ES256 (P-256), which every major passkey manager does.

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
| `webauthn.rpName` | Name shown in the passkey prompts. |
| `webauthn.rpId` | Domain the passkeys are bound to. Defaults to the current hostname. See [Choose the relying party ID](#choose-the-relying-party-id). |
| `webauthn.promptTimeoutMs` | How long a passkey prompt waits for the user before failing with `PasskeyCancelledError`. Defaults to 60 seconds. Browsers may clamp it. |
| `onConnect` | Signs your message, such as a sign-in challenge, with the prompt that opens an existing passkey, and picks the user's address among its candidates. See [Open an existing passkey with one prompt](#open-an-existing-passkey-with-one-prompt). |
| `rememberOnDisconnect` | Keeps the public key and credential ID after a disconnect, so the next connect on this browser opens the same wallet without a prompt. Defaults to `false`. |
| `wallet.name` | Name in wallet lists, such as the dApp Kit connect modal. Defaults to `Sign in with Passkey`. dApp Kit reconnects a wallet by its name, so keep it stable. |
| `wallet.icon` | Icon in wallet lists, as a data URL. Defaults to a person with a key, the usual passkey symbol. |

### Create and connect

| Action | Call | Passkey prompts |
| --- | --- | --- |
| Create a new wallet | `await createPasskeyWallet({ wallet, label })` | 1 |
| Use an existing passkey, on a new browser or after a disconnect | `await dAppKit.connectWallet({ wallet })` | 2, the first in the passkey picker. 1 with `onConnect` when it picks the address. 0 after a disconnect with `rememberOnDisconnect` |
| Reload the page | dApp Kit auto-connect | 0 |
| Sign | Any signing feature | 1 per signature |

Passkey prompts never overlap: each one waits for the earlier ones, and a refused prompt fails only its own action. Calling `createPasskeyWallet()` again while a creation is pending returns that same creation, so a double click creates one passkey. Overlapping connects share their prompts and one `onConnect` call. A connect that waited for a creation opens the created wallet without a prompt.

`createPasskeyWallet()` returns the accounts and the new passkey's `credentialId`, public like the address. A server that saves it with the address finds the user's candidate when `onConnect` opens this passkey on another device.

`label` names the passkey in the password manager, such as the user's email, so a user with several wallets can tell them apart. It defaults to `webauthn.rpName`.

`wallet` is the passkey wallet from dApp Kit's `useWallets()`, found with `isPasskeyWallet()`, or the `wallet` returned by `registerPasskeyWallet()`.

`standard:connect` never creates a passkey: with no connected wallet it opens the wallet of the passkey the user picks. After creating one, call `connectWallet()` so dApp Kit marks the wallet as connected:

```tsx
import { useDAppKit, useWallets } from '@mysten/dapp-kit-react';
import { createPasskeyWallet, isPasskeyWallet } from '@sugarcasino/passkey-wallet';

const dAppKit = useDAppKit();
const wallet = useWallets().find((uiWallet) => isPasskeyWallet(uiWallet));

async function createWallet(email: string) {
	await createPasskeyWallet({ wallet: wallet!, label: email });
	await dAppKit.connectWallet({ wallet: wallet! });
}

async function useExistingPasskey() {
	await dAppKit.connectWallet({ wallet: wallet! });
}
```

A disconnect forgets the wallet on this browser, so offer both creating a wallet and using an existing passkey to a disconnected user. With `rememberOnDisconnect`, the next connect opens the same wallet again without a prompt, and only creating a passkey opens another wallet on this browser. Keep it off where users share browsers: it shows the next user which address was used.

#### Open an existing passkey with one prompt

A passkey signature does not carry the public key. One signature narrows it down to a few candidate addresses, and a second signature with the same passkey identifies the address. Pass `onConnect` to make that one prompt count: `sign(message)` asks for the passkey once and signs `message` as a Sui personal message. It returns the ID of the passkey the user picked (`credentialId`) and each candidate address with the signature serialized for it (`candidates`). Return the user's address and opening the passkey takes one prompt. Return `null` and the wallet asks a second time. It also applies to the dApp Kit connect modal.

```ts
passkeyWalletInitializer({
	webauthn: { rpName: 'My App', rpId: 'app.example.com' },
	// One prompt opens the wallet and signs the user in.
	onConnect: async (sign) => {
		const challenge = await challengePromise; // requested before the click, see below
		const { credentialId, candidates } = await sign(new TextEncoder().encode(challenge.message));
		return signIn(challenge, credentialId, candidates); // the candidate with an account or history, or null
	},
});
```

Every candidate's signature verifies, because each candidate key is recovered from that signature. Pick the address by something only the passkey's own address has, such as the public key your server saved with `credentialId` at sign-up or a transaction it sent, then sign the user in with that candidate's signature. Anyone can send coins to another candidate, so a balance proves nothing.

Safari may refuse a passkey prompt that does not follow a click closely. Fetch what `sign` needs before the user clicks, such as when the sign-in dialog opens.

Connections and disconnections follow across tabs. If the browser blocks storage, the wallet stays connected until the page reloads. `unregister()` also stops following other tabs.

### Sign and execute

The wallet implements `sui:signPersonalMessage`, `sui:signTransaction` and `sui:signAndExecuteTransaction`. Use them through dApp Kit as with any other wallet. Signatures are Sui passkey signatures, so `verifyPersonalMessageSignature()` from `@mysten/sui/verify` verifies them.

A transaction can execute and still fail on-chain without throwing: check `result.$kind === 'FailedTransaction'` on what `signAndExecuteTransaction()` returns before showing success.

### Errors

Errors the user can recover from extend `PasskeyWalletError`:

| Error | Cause | What to show |
| --- | --- | --- |
| `PasskeyCancelledError` | The passkey prompt was closed, refused or timed out. The wallet stays connected. | Offer to try again: the next action asks for the passkey. |
| `PasskeyNotConnectedError` | The account that signs is not the connected one, such as after a disconnect in another tab. | Offer to connect again. |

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

An empty `clients` list, an invalid `promptTimeoutMs` and an unsupported chain throw `RangeError`. `createPasskeyWallet()` throws `TypeError` for a wallet that is not a passkey wallet.

## Choose the relying party ID

The browser only lets a page use an `rpId` equal to its own domain or a parent domain, so another site cannot open your users' wallets.

- Pick the narrowest `rpId` that covers your app, such as `app.example.com` rather than `example.com`. Every subdomain of the `rpId` can ask for the passkey, and the prompt shows the same domain, so a compromised or third-party subdomain can open the wallets.
- Choose it before users hold funds. Passkeys stay bound to it, so changing it later locks users out of their wallets.
- Other origins and native apps get access only if the domain allows them, through `/.well-known/webauthn` (related origins) or app association files. Do not list origins you do not control.

## Demo

[`demo/`](demo) creates a passkey wallet or opens an existing one, signs a message, signs a transaction and executes it on testnet.

```bash
pnpm install
pnpm --dir packages/passkey-wallet/demo dev
```

Get testnet SUI for gas from the [Sugar faucet](https://faucet.sugar.win/?network=testnet).

## Documentation

The package includes [an agent skill](skills/passkey-wallet/SKILL.md) that loads full instructions from [SugarCasino/agent-skills](https://github.com/SugarCasino/agent-skills) at the commit pinned for this release. Install the full skills with `npx skills add SugarCasino/agent-skills --skill passkey-wallet`.
