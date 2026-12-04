---
'@sugarcasino/suifrens-display-system': minor
---

Fix animation playback edge cases and rename a shadow mode.

- Keep newly registered parts in phase with playback, retain elapsed fallback time and settle zero-duration sequences.
- Restore SVG transforms on detach so reattaching an element in React Strict Mode applies its animation pose only once.
- Rename the `AnimationSequence.shadow` mode `falling` to `projected`. Update custom sequences to use the new name. The death presets retain their existing visuals.
