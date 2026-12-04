---
'@sugarcasino/sdk': patch
---

Internal cleanup of the referral views and integer coercion.

- Share referral claim simulation and decoding between the commission and level-up reward views, preserving their zero fallback.
- Clarify unsigned integer coercion and how PvP Coinflip lobby reads fall back to bulk object fetching.
