---
'@sugarcasino/sdk': patch
---

Reject invalid transaction inputs and failed referral reads.

- Transaction amounts and bet counts throw `TypeError` unless they are numbers or `bigint`, and `RangeError` above the Move `u64` maximum.
- `view.referral` claim reads reject when the claim transaction cannot be built or the provider fails, instead of returning `0n`. Claims that abort in simulation still return `0n`.
