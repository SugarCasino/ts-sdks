---
'@sugarcasino/mcp': patch
---

Make wallet storage resilient to malformed or interrupted writes.

- Pairing validates and normalizes connected wallet addresses, and a malformed profile no longer makes healthy ones unavailable.
- Unrecognized connected-wallet metadata still reads as an empty profile, and a refused profile update leaves the file intact.
- Session wallet saves interrupted between the system keychain and the local index are recovered, and listing and selection use one index snapshot.
