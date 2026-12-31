---
'@sugarcasino/suifrens-display-system': minor
---

Type the phase of a duel and move its display text to a separate field.

- `useDuelScript` returns `state.phase` as a `DuelPhase`: `ready`, `wait`, `pose`, `attack`, `death`, `victory`, `complete` or `error`. The type is exported from `/battle`.
- Replace `'Complete'` with `'complete'` and `'Error'` with `'error'` where you compare `state.phase`.
- Read the step `label`, or the script name before the duel starts, from `state.label`. To always show a text, use `state.label ?? state.phase`.
