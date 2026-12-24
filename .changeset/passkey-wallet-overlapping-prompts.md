---
'@sugarcasino/passkey-wallet': patch
---

Passkey prompts no longer overlap.

- Creating a wallet, connecting and signing wait for each other's prompts.
- Overlapping `createPasskeyWallet()` calls create one passkey and return the same result.
- Overlapping connects share their prompts and call `onConnect` once.
- Connecting while a creation is pending opens the created wallet without another prompt.
