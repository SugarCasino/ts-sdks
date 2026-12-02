---
'@sugarcasino/suifrens-display-system': patch
---

- Remove the `_d5cbb1` key from `COLORS` and the SuiFren color types. It duplicated Chino (`d5cbb1`) and rendered an invalid fill. Use `d5cbb1` instead.
- `useDuelScript` no longer restarts the duel on every render when it receives an inline `script` object whose steps have not changed.
- `SuiFrenBattleSprite` gives each sprite its own hit-flash filter id, so several sprites on one page no longer share a DOM id. The filter id is now generated per instance and referenced as `url("#…")`.
- `MinecraftHealthBar` rounds a fractional `hearts` value down once and uses that count both to draw the hearts and to split health between them. Whole heart counts behave as before.
