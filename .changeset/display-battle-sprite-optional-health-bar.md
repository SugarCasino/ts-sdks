---
'@sugarcasino/suifrens-display-system': major
---

`SuiFrenBattleSprite` takes its health bar as one optional `healthBar` prop, typed `MinecraftHealthBarProps`, in place of `health`, `maxHealth`, `label` and `healthBarProps`. Omit `healthBar` to render the sprite without a health bar.

`MinecraftHealthBar` treats a `maxHealth` below 0 as 0: it draws empty hearts and reads `0/0` instead of full hearts and a negative total. With no health left, every heart is empty, including when `maxHealth` is 0.
