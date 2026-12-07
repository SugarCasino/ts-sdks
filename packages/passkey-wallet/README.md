# `@sugarcasino/passkey-wallet`

A self-custodial Sui wallet unlocked by a passkey. It is a [Wallet Standard](https://docs.sui.io/standards/wallet-standard) wallet, so dApp Kit lists it with the other wallets.

- The wallet key is a secp256r1 key derived from the passkey with the [WebAuthn PRF extension](https://w3c.github.io/webauthn/#prf-extension). A synced passkey, in iCloud Keychain, Google Password Manager or another password manager, opens the same wallet on every device. A passkey that was lost and never synced cannot be recovered.
- The wallet runs on its own origin, such as `wallet.example.com`, apart from the dApp. The passkey, the derived key and the session stay there. The dApp holds only a connection token, so a script injected into it, such as an XSS, a compromised dependency or a tag manager, can ask for signatures but never take the key.
- During a session, a hidden frame of the wallet signs what its `policy` allows without a prompt. Anything else opens a popup where the user reviews the request and unlocks with the passkey.

It runs only in the browser, in a secure context (`https://` or `localhost`), and needs a passkey with PRF support. Other passkeys fail with `PasskeyPrfUnsupportedError`.

## Installation

```bash
pnpm add @sugarcasino/passkey-wallet@beta @mysten/sui @mysten/dapp-kit-react
```

## The wallet page

Serve one page on the wallet origin that renders `PasskeyWalletHost` alone:

```tsx
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { PasskeyWalletHost } from '@sugarcasino/passkey-wallet/host/react';

<PasskeyWalletHost
	clients={[
		new SuiGrpcClient({ network: 'mainnet', baseUrl: 'https://fullnode.mainnet.sui.io:443' }),
	]}
	allowedOrigins={['https://app.example.com']}
	policy={(request) => isAllowedWithoutPrompt(request)}
	sessionDurationMs={7 * 24 * 60 * 60 * 1000}
	webauthn={{ rpName: 'My App' }}
/>;
```

| Option | Description |
| --- | --- |
| `clients` | One client per network the dApps use. The popup simulates each transaction with the client of its chain and shows the balance changes and the network fee before the user approves it. |
| `allowedOrigins` | Exact origins of the dApps that use the wallet. Never the wallet's own origin. |
| `policy` | Required when `sessionDurationMs` is more than `0`. Receives each signature request (`kind`, `origin`, `address`, and the parsed `transaction` or the `message`) and returns whether the hidden frame may sign it without a prompt during a session. Allow only what may be signed unseen, such as calls to your own packages with a limit, and leave withdrawals and transfers to the popup. Without sessions the frame never signs, so it is unused. |
| `sessionDurationMs` | How long an unlock lasts. Defaults to `0`: no session, every signature opens the popup and asks for the passkey. |
| `webauthn.rpName` | Name shown in the passkey prompts and at the top of the wallet page. |
| `icon` | `PasskeyWalletHost` and `<passkey-wallet-host>` only: logo at the top of the wallet page, as a URL on the wallet origin or a data URL. Defaults to the passkey symbol. |
| `webauthn.rpId` | Domain the passkeys are bound to. Defaults to the wallet's hostname. See [Choose the relying party ID](#choose-the-relying-party-id). |
| `webauthn.promptTimeoutMs` | How long a passkey prompt waits for the user before failing with `PasskeyCancelledError`. Defaults to 60 seconds. Browsers may clamp it. |

The component renders the `<passkey-wallet-host>` web component, which carries its own styles: Sui colors, following the system light or dark mode. Without React, import the element and set its options, read once:

```ts
import '@sugarcasino/passkey-wallet/host/element';

const wallet = document.createElement('passkey-wallet-host');
wallet.options = { clients, allowedOrigins, webauthn: { rpName: 'My App' } };
document.body.append(wallet);
```

For screens of your own, `createPasskeyWalletHost()` from `@sugarcasino/passkey-wallet/host` returns the same states.

### Colors

Only the wallet page sets its colors: dApps send their name and icon, never styles, so they cannot disguise an approval screen. To match your brand, set the `--pkw-*` variables on `:root` or on `passkey-wallet-host` in a stylesheet of the page. They reach the element's shadow root. The light mode sets its own values in `@media (prefers-color-scheme: light)`, so override both modes.

```css
:root {
	--pkw-accent: #b48cff;
	--pkw-panel-head: #3a2763;
}

@media (prefers-color-scheme: light) {
	:root {
		--pkw-panel-head: #e6dcff;
	}
}
```

| Variables | Used for |
| --- | --- |
| `--pkw-background`, `--pkw-surface`, `--pkw-surface-raised` | Page, card, and raised blocks such as the account. |
| `--pkw-panel`, `--pkw-panel-head`, `--pkw-border` | Panels of the approval screens, their headers, and separators. |
| `--pkw-text`, `--pkw-muted` | Main and secondary text. |
| `--pkw-accent`, `--pkw-accent-hover`, `--pkw-on-accent` | Links, network badge, icons and focus ring. Their tinted backgrounds follow `--pkw-accent`. |
| `--pkw-approve`, `--pkw-approve-hover`, `--pkw-on-approve` | Approve button. |
| `--pkw-reject`, `--pkw-reject-hover`, `--pkw-on-reject` | Reject button. |
| `--pkw-positive`, `--pkw-danger`, `--pkw-danger-surface`, `--pkw-warning` | Coin inflows, outflows and errors, and warnings. |
| `--pkw-radius`, `--pkw-font`, `--pkw-mono` | Card corners, text font and code font. |

- Serve the wallet page with `connect-src` limited to the fullnodes of `clients`, `script-src 'self'`, `style-src 'self'`, `img-src 'self' data:`, no third-party scripts, and `frame-ancestors` limited to `allowedOrigins`. Add the wallet origin to the dApp's `frame-src`.
- Keep the wallet on the same site as the dApp, such as `wallet.example.com` for `app.example.com`. Browsers partition the storage of cross-site frames, so the frame would not see the session opened in the popup.
- The host refuses to start with sessions but without `policy`, outside a secure context, or when `allowedOrigins` contains its own origin.

## The dApp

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
		passkeyWalletInitializer({ host: { url: 'https://wallet.example.com/', appName: 'My App' } }),
	],
});
```

The initializer registers the wallet with one dApp Kit client per network. Without dApp Kit, register it yourself: `const { wallet, unregister } = registerPasskeyWallet({ clients, host })` returns the wallet and a function that removes it.

| Option | Description |
| --- | --- |
| `clients` | `registerPasskeyWallet()` only: one client per supported network. They build and execute transactions. |
| `host.url` | URL of the wallet page, on another origin than the dApp. |
| `host.appName` | Name of the dApp in the wallet's approval screens. Defaults to the dApp's hostname. |
| `host.appIcon` | Icon of the dApp in the wallet's approval screens, as a PNG, SVG, WebP or GIF data URL under 100 KB. The wallet ignores other URLs, so the dApp cannot track the popup. Defaults to the first letter of `appName`. |
| `wallet.name` | Name in wallet lists, such as the dApp Kit connect modal. Defaults to `Passkey`. dApp Kit reconnects a wallet by its name, so keep it stable. |
| `wallet.icon` | Icon in wallet lists, as a data URL. Defaults to a person with a key, the usual passkey symbol. |

### Create and connect

| Action | Call | Passkey prompts |
| --- | --- | --- |
| Create a new wallet | `await createPasskeyWallet(wallet, { label })` | 1 in the popup (2 if the authenticator cannot evaluate PRF at creation) |
| Use an existing passkey, on a new browser or after a disconnect | `await dAppKit.connectWallet({ wallet })` | 1 in the popup, in the passkey picker |
| Reload the page | dApp Kit auto-connect | 0 |
| Sign what `policy` allows, during a session | Any signing feature | 0, in the hidden frame |
| Sign anything else, or after the session ends | Any signing feature | 1 in the popup |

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

Open the popup from a click: browsers block popups opened otherwise. A signature that needs the popup opens it after the frame answers, so a browser may still block it, which fails with `PasskeyWalletPopupBlockedError`: offer a button that retries.

A disconnect forgets the connection on this browser and ends the session in the wallet, so offer both creating a wallet and using an existing passkey to a disconnected user.

### Sign and execute

The wallet implements `sui:signPersonalMessage`, `sui:signTransaction` and `sui:signAndExecuteTransaction`. Use them through dApp Kit as with any other wallet. The dApp builds and executes transactions, the wallet only signs. Signatures are standard secp256r1 Sui signatures, so `verifyPersonalMessageSignature()` from `@mysten/sui/verify` verifies them.

### Errors

Errors the user can recover from extend `PasskeyWalletError`:

| Error | Cause | What to show |
| --- | --- | --- |
| `PasskeyCancelledError` | The popup or the passkey prompt was closed, refused or timed out. The wallet stays connected. | Offer to try again. |
| `PasskeyPrfUnsupportedError` | The passkey manager does not support the PRF extension. | Suggest iCloud Keychain, Google Password Manager or another passkey manager. |
| `PasskeyWalletMismatchError` | The chosen passkey opens another wallet than the connected one. | Ask for the passkey of the connected wallet, or disconnect. |
| `PasskeyWalletPopupBlockedError` | The browser blocked the wallet popup. | Offer a button that retries, or ask to allow popups. |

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

- Keep the default, the wallet's own hostname, such as `wallet.example.com`. Never use a parent domain such as `example.com`: the dApp could then ask for the passkey itself and derive the key. Every subdomain of the `rpId` can ask for the passkey, and the prompt shows the same domain, so a compromised or third-party subdomain can open the wallets.
- Choose it before users hold funds. Passkeys stay bound to it, so changing it later locks users out of their wallets.
- Other origins and native apps get access only if the domain allows them, through `/.well-known/webauthn` (related origins) or app association files. Do not list origins you do not control.

## Demo

[`demo/`](demo) creates a passkey wallet or opens an existing one, signs a message, signs a transaction and executes it on testnet. The app runs on port 5173 and the wallet host on port 5174, so start both:

```bash
pnpm install
pnpm --dir packages/passkey-wallet/demo dev
pnpm --dir packages/passkey-wallet/demo dev:host
```

Open http://localhost:5173. The demo host signs messages and self-transfers without a prompt for 7 days, and Sign and execute sends 1 MIST to another address, so it opens the popup; set `VITE_SESSION_DURATION_MS=0` to prompt every time. Both run on `localhost`, so this demo does not isolate the relying party ID: in production, use a separate hostname for the wallet.

Get testnet SUI for gas from the [Sui faucet](https://faucet.sui.io/).

## Documentation

The package includes [an agent skill](skills/passkey-wallet/SKILL.md) that loads full instructions from [SugarCasino/agent-skills](https://github.com/SugarCasino/agent-skills) at the commit pinned for this release. Install the full skills with `npx skills add SugarCasino/agent-skills --skill passkey-wallet`.
