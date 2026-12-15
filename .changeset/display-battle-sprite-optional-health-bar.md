---
'@sugarcasino/suifrens-display-system': minor
---

`SuiFrenBattleSprite` renders without a health bar when `health` and `maxHealth` are omitted. `label` and `healthBarProps` apply only with a health bar.

`MinecraftHealthBar` treats a `maxHealth` below 0 as 0: it draws empty hearts and reads `0/0` instead of full hearts and a negative total. With no health left, every heart is empty, including when `maxHealth` is 0.
