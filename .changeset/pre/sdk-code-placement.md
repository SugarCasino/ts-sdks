---
'@sugarcasino/sdk': minor
---

- `@sugarcasino/sdk/utils` now exports `optionalOptions`, which copies options without their `undefined` fields for APIs that need absent optional fields, and `DEFAULT_CACHE_TTL_MS`, the default `cacheTtl` of 30 minutes.
