---
'@sugarcasino/suifrens-display-system': minor
---

Export `SoccerTeamPattern` and tighten asset handling.

- Export `SoccerTeamPattern`, the type of the already public `SoccerTeamKit.pattern`, from `@sugarcasino/suifrens-display-system/kits`.
- The external renderer ignores accessory names that only match inherited object keys, such as `constructor`, instead of using them as asset sources.
- The README warns that `renderOptions.assetSrc` loads any URL and must not come from untrusted input.
- Internal: remove an unused pivot override path and simplify element registration. Rendering is unchanged.
