---
'@sugarcasino/passkey-wallet': major
---

Keep the key out of the dApp: the wallet now runs on its own origin.

- The in-page wallet is removed, because any script in the dApp's page could ask for the passkey and derive the key. `registerPasskeyWallet()` and `passkeyWalletInitializer()` now require `host: { url, appName }` and no longer take `webauthn` or `sessionDurationMs`, which move to the wallet page.
- `@sugarcasino/passkey-wallet/host/react` exports `PasskeyWalletHost`, the wallet page. It renders the `<passkey-wallet-host>` web component from `@sugarcasino/passkey-wallet/host/element`, usable without React, which carries its styles. The `--pkw-*` variables set its colors. `@sugarcasino/passkey-wallet/host` exports `createPasskeyWalletHost()` for your own screens. Its `policy`, required when `sessionDurationMs` is more than `0`, decides what a hidden frame signs without a prompt during a session. Anything else opens a popup where the user approves with the passkey.
- The wallet page takes `clients`, one per network. Its popup simulates each transaction and shows the balance changes, the network fee and whether it would fail, with the SuiNS name next to each address that has one. It opens as a small window instead of a full tab.
- `host.appIcon` shows the dApp's icon in the approval screens, and the `icon` option of the wallet page sets the wallet's logo. Opened directly, the wallet page shows the wallet last opened on the browser.
- New `PasskeyWalletPopupBlockedError` when the browser blocks the wallet popup.
- Wallets created with the in-page version are bound to the dApp's hostname. Do not reuse it as the wallet page's `webauthn.rpId`, which would let the dApp ask for the passkey again: users create a new wallet and move their funds to it.
