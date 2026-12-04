---
'@sugarcasino/suifrens-display-system': patch
---

Lighten the embed bundle and rendered markup.

- The `/embed` entry no longer bundles the VIP crown accessory list.
- Nested expression `<svg>` elements drop the repeated `xmlns` (the root keeps it), Bullshark Dizzy drops its unused `version`, `x` and `y`, and Capy Dizzy, Goofy and Grimace gain the canvas `viewBox` like the other expressions. Rendering is unchanged.
- Internal reorganization of animation, accessory, kit and battle helpers. Rendering, timing and public exports are unchanged.
