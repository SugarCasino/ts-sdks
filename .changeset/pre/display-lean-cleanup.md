---
'@sugarcasino/suifrens-display-system': patch
---

Lighten rendered markup and fix several rendering bugs, with one breaking markup change.

- Remove the `_d5cbb1` key from `COLORS` and the SuiFren color types. It duplicated Chino (`d5cbb1`) and rendered an invalid fill. Use `d5cbb1` instead.
- `useDuelScript` no longer restarts the duel on every render when it receives an inline `script` object whose steps have not changed.
- `SuiFrenBattleSprite` gives each sprite its own hit-flash filter id, so several sprites on one page no longer share a DOM id. The filter id is now generated per instance and referenced as `url("#…")`.
- `MinecraftHealthBar` rounds a fractional `hearts` value down once and uses that count both to draw the hearts and to split health between them. Whole heart counts behave as before.
- **Breaking (rendered SVG markup):** Animated body parts are now named instead of detected from their transform matrix. Every native body, head, arm, leg, tail and fin group, and the matching limb groups in the built-in accessory artwork, carries `data-suifren-animation-part="<part>"`. Animation no longer recognises groups by matrix strings, so custom SVG content must name its animated groups with that attribute. Redundant identity transforms (`matrix(1, 0, 0, 1, 0, 0)`) and the groups that only held them are removed from the markup and the accessory artwork. Rendering and animation look the same.
- Rendered markup is smaller: redundant whitespace inside path data is removed, and so are unused `id` attributes from the character and accessory artwork. Ids that are still referenced (clip paths, filters, kit templates, symbol fragments and accessory limb groups) are kept. Rendering is unchanged.
- Rendered markup no longer carries `data-runner-kit` on runner kit artwork, and goth boots name their sides with `data-suifren-boot-side` instead of `data-boot-side`. The kit pattern slot placeholder is now `data-suifren-pattern-slot`; it is replaced before rendering and never appears in the output.
