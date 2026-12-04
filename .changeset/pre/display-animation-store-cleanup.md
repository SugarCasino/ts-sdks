---
'@sugarcasino/suifrens-display-system': minor
---

Clean up animation internals and export `SoccerTeamPattern`.

- Internal animation cleanup with no change to rendering: removed an unused pivot override path and simplified element registration.
- Export the `SoccerTeamPattern` type from `@sugarcasino/suifrens-display-system/kits`. It is the type of `SoccerTeamKit.pattern`, which was already public.
- The external renderer ignores accessory names that only match inherited object keys, such as `constructor`, instead of passing them on as asset sources.
- The README warns that `renderOptions.assetSrc` loads any URL, so it must not come from untrusted input.
