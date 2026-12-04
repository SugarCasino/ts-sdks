---
'@sugarcasino/suifrens-display-system': patch
---

Name animated parts in the markup (breaking), lighten the markup and fix rendering bugs.

- **Breaking (rendered SVG markup):** animated groups are named with `data-suifren-animation-part="<part>"` instead of detected from their transform matrix. This covers every native body, head, arm, leg, tail and fin group and the matching limb groups in built-in accessory artwork. Custom SVG content must add the attribute to its animated groups. Identity transforms (`matrix(1, 0, 0, 1, 0, 0)`) and the groups that only held them are removed. Rendering and animation look the same.
- Remove the `_d5cbb1` key from `COLORS` and the SuiFren color types; it duplicated Chino and rendered an invalid fill. Use `d5cbb1`.
- `useDuelScript` no longer restarts the duel on every render when an inline `script` object keeps the same steps.
- `SuiFrenBattleSprite` generates its hit-flash filter id per instance, referenced as `url("#…")`, so sprites on one page no longer share a DOM id.
- `MinecraftHealthBar` rounds a fractional `hearts` value down once and uses that count to draw the hearts and split health. Whole counts are unchanged.
- Smaller markup: path data loses redundant whitespace, and character and accessory artwork lose unused `id` attributes. Referenced ids (clip paths, filters, kit templates, symbol fragments, accessory limb groups) stay. Rendering is unchanged.
- Runner kit artwork drops `data-runner-kit`, goth boots use `data-suifren-boot-side` instead of `data-boot-side`, and the kit pattern slot placeholder becomes `data-suifren-pattern-slot`, which is replaced before rendering.
