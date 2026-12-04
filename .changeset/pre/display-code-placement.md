---
'@sugarcasino/suifrens-display-system': patch
---

Reorganize internal helpers and lighten rendered markup.

- Internal reorganization of animation, accessory, kit and battle helpers. Rendering, animation timing and public exports are unchanged.
- The `/embed` entry no longer bundles the VIP crown accessory list.
- Rendered expression markup is lighter: nested expression `<svg>` elements no longer repeat `xmlns` (the root `<svg>` keeps it), Bullshark Dizzy drops its unused `version`, `x` and `y` attributes, and Capy Dizzy, Goofy and Grimace gain the canvas `viewBox` like the other expressions. Rendering is unchanged.
