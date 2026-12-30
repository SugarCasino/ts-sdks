---
'@sugarcasino/suifrens-display-system': minor
---

Align the names of the thumb gestures and of the footwear category.

- Replace `gesture="thumbs_up"` with `gesture="thumbsUp"` and `gesture="thumbs_down"` with `gesture="thumbsDown"`. The SVG `data-suifren-gesture` attribute uses the new names.
- Every accessory of type `feet` now has the category `shoes`. Replace `'feet'` with `'shoes'` where you compare `category`.
