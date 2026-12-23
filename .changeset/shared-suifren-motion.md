---
'@sugarcasino/suifrens-display-system': minor
---

Add shared Suifren gestures and idle accents, and smooth out movement between animations.

- Share single and double waves, held versions for posed finishes, and the `fistPump`, `shimmy`, `salute` and `bow` gestures.
- Waves and salutes turn the native hands around the shoulder-to-grip axis. Use `armRoll` in custom arm poses to turn the hand while keeping held artwork facing the same way.
- The right arm stays attached and lifts outward during `celebrate`.
- Use `sitRelaxed` for sitting with a pause before standing, or select a short idle accent for a look, nod, fidget or greeting.
- Walking, running and sprinting now share a stride with alternating foot contacts. Use `walkLite` for the walking legs and head. Change `playback.speed` mid-stride to adjust the full sprint.
- Both playback engines preserve the current frame on pause and speed changes. Switching animations blends from the live pose unless `transitionMs` is zero or motion is reduced.
- Seated, crouching and fallen poses connect to their next action. Repeating gestures return to their starting pose. Jumps and cheers cast airborne shadows.
- Embedded sleeves follow raised arms without applying the same pose twice. Shirts and runner kits follow pointing and thumb gestures on both species.
- Runner shirts now have color-matched sleeves that follow the native arms in both renderers.
- The right fist turns and travels forward during `punch`. In `kick`, the rear foot rolls onto the toe, pushing the body forward as the striking leg swings from the hip. Scripted duels now time built-in strikes to contact unless you set `target.delayMs`.
- Sample the interpolated pose of any sequence at a time in milliseconds with `sampleAnimationSequence` from `/animation`.
