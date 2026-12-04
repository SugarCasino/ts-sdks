---
'@sugarcasino/mcp': patch
---

Internal cleanup of read-only plans and cursor checks.

- Resolve each referral or SweetHouse package ID once per read-only plan, for both the transaction target and package metadata.
- NFT and wallet balance reads share continuation cursor validation.
