---
'@sugarcasino/suifrens-display-system': minor
---

Fix the ground shadow during blends and the hand gestures under the wizard robe.

- An airborne or projected shadow follows the body until it finishes blending into an animation with a static or projected shadow.
- `thumbs_up`, `thumbs_down` and `point` extend the hand past the wizard robe's cuff.
- The right arm returns more evenly in `melee`.
- `resolveSoccerTeamKit` takes `{ team, side }` in place of `(country, side)`.
- `clamp` takes `{ value, min, max }` in place of `(value, min, max)`.
- `getPresetDurationMs` takes `{ preset, playback }` in place of `(preset, playback)`.
- `playState` accepts `'idle'`, `'running'` and `'paused'`. Use `'idle'` in place of `'stopped'`.
- Accessory `type` accepts only the values in `ACCESSORY_TYPES`, exported from `/accessories` with the `AccessoryType` and `AccessorySlotKey` types.
- Export `CAPY_EAR_SHAPES` from `/attributes`, and the `DuelHealth` and `UseDuelScriptResult` types from `/battle`. Duel step labels are optional.
- Animation and duel presets accept only `AnimationPresetName` values, so TypeScript reports a misspelled name. `getPresetSequence` always returns a sequence.
- Import the `SuiFrenGesture` type from `/attributes`. The `ExpressionMood` type is removed.
