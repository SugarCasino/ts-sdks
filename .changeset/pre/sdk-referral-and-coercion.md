---
'@sugarcasino/sdk': patch
---

Internal cleanup of the referral views and integer coercion.

- The commission and level-up reward views share claim simulation and decoding, keeping their zero fallback.
- Clarify unsigned integer coercion and how PvP Coinflip lobby reads fall back to bulk object fetching.
