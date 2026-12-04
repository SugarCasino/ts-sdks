---
'@sugarcasino/mcp': patch
---

Make wallet storage resilient to malformed or interrupted writes.

- Validate and normalize connected wallet addresses during pairing and keep healthy profiles available when another profile is malformed.
- Keep the empty-profile fallback when reading unrecognized connected-wallet metadata and preserve the file when a profile update is refused.
- Recover session wallet saves interrupted between the system keychain and the local index, and use one index snapshot to list and select session wallets.
