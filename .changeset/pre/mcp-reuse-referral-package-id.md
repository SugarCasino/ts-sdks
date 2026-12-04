---
'@sugarcasino/mcp': patch
---

Simplify referral plans and pagination checks.

- Resolve each referral or SweetHouse package ID once per read-only plan and reuse it in the transaction target and package metadata.
- Share continuation cursor validation between NFT and wallet balance reads.
