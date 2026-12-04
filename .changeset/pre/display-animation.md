---
'@sugarcasino/suifrens-display-system': minor
---

Fix animation playback edge cases and rename a shadow mode.

- Keep newly registered parts in phase with playback, retain elapsed fallback time and settle zero-duration sequences.
- Restore SVG transforms on detach, so reattaching in React Strict Mode applies the animation pose once.
- Rename the `AnimationSequence.shadow` mode `falling` to `projected`; update custom sequences. Death presets look the same.
