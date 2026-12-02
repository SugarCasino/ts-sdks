---
'@sugarcasino/sdk': minor
---

- Add an optional `packageIds` option to `parseGameEvent` and `parseSugarEvent`. When it is set, events whose type or `Game` type argument comes from another package return `null`.
