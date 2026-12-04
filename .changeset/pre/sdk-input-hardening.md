---
'@sugarcasino/sdk': patch
---

Reject invalid transaction inputs and failed referral reads.

- Reject transaction amounts and bet counts that are not numbers or `bigint` with `TypeError`, and values above the Move `u64` maximum with `RangeError`.
- Reject `view.referral` claim reads when the claim transaction cannot be built or the provider fails, instead of returning `0n`. Claims that abort during simulation still return `0n`.
