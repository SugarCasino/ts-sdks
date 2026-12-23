# `@sugarcasino/suifrens-display-system`

React components for rendering and animating Suifrens capys and bullsharks with accessories and outfits.

The capy and bullshark renderers and their accessory artwork come from Mysten Labs' [SuiFrens Display System](https://github.com/MystenLabs/suifrens-display-system). Sugar adds gestures, animation playback, VIP crowns, and runner and football kits. Both the original project and Sugar's adaptation use the [Apache License 2.0](LICENSE).

## Installation

```bash
pnpm add @sugarcasino/suifrens-display-system@beta
```

Releases are published on the `beta` dist-tag. `@latest` does not yet point to a usable release.

Use ESM imports and install React and React DOM `^18.2.0 || ^19.0.0` as peer dependencies.

## Usage

The same `SuiFrenImage` component renders both species. It recognizes a capy by its `earShape` and a bullshark by its `finStyle`.

```tsx
import { SuiFrenImage } from '@sugarcasino/suifrens-display-system';
import type { CapyAttributes } from '@sugarcasino/suifrens-display-system/attributes';

const attributes = {
	mainColor: '6fbbee',
	secondaryColor: 'e6fbff',
	skin: 'basic',
	expression: 'happy',
	earShape: 'default',
} satisfies CapyAttributes;

export function CapyAvatar() {
	return <SuiFrenImage attributes={attributes} renderSize={240} shadow />;
}
```

Colors are lowercase palette keys without a leading `#`. For a bullshark, use `BullsharkAttributes` with `finStyle: 'classic'`. The color, skin and expression fields stay the same. Import `SuiFrenAppearance` from `/attributes` to share those fields between species.

## Rendering and animation

The root `SuiFrenImage` loads accessory SVGs as separate files the browser can cache. To embed the catalogue artwork, VIP crowns included, in the SVG itself, import the same component from `/embed`. An app that uses only this renderer ships no separate crown SVG files.

```tsx
import { SuiFrenImage } from '@sugarcasino/suifrens-display-system/embed';

<SuiFrenImage attributes={attributes} renderSize={240} />;
```

Both renderers accept the same props. Set `detail="head"` for a portrait and pass catalogue entries or custom `SuiFrenAccessory` objects through `accessories`. The `gesture` prop accepts `thumbs_up`, `thumbs_down` or `point`, listed in `SUIFREN_GESTURES` from `/attributes`. Held objects take precedence over gestures, and gestures don't affect portraits.

Use `buildRunnerAccessories` from `/kits` to dress either species in a runner kit. The shirt’s color and bib come from the kit options, and each sleeve follows its own arm during animation. Sleeves also follow the foreground arm for `point`, `thumbs_up` and `thumbs_down`.

The object returned by `resolveSoccerTeamKit({ team: 'GLOBAL' })` can be reused as a soccer kit. Custom team codes use one to four uppercase letters or digits, and kit objects need valid colors and a supported pattern.

`renderOptions.placement` positions an accessory per species in either renderer. For example, `{ bullshark: { x: 40, y: -20 } }` shifts the artwork only on bullsharks. Placement also supports rotation in degrees and uniform scale around `originX` and `originY`, which default to the center of the character canvas.

For ordinary accessories, set `renderOptions.assetSrc` to replace the catalogue artwork. The embedded renderer uses that source directly, so pass an SVG data URL when the export must stand alone. The renderer loads any URL you pass, so build `assetSrc` only from URLs and data URLs you control.

To adjust the framing in either renderer, set `renderOptions.viewport` in the character's SVG coordinates, for example `{ x: -100, y: 0, width: 3200, height: 3000 }`. Leave it unset to use the accessory's default framing. For a crown in the `crowns` category with a VIP catalogue name, the default framing includes the padding around the artwork, even with your own `assetSrc`.

Pass either a built-in `preset` or your own `sequence`. Core presets play immediately; other catalogues load the first time you use one of their presets. To check a preset name in TypeScript, import `AnimationPresetName` from `/animation` and write `const preset = 'walk' satisfies AnimationPresetName`. The type and the synchronous helpers in `/animation` cover the full catalogue.

This capy walks on a loop:

```tsx
<SuiFrenImage
	attributes={attributes}
	renderSize={240}
	animation={{ preset: 'walk', playback: { iterations: 'infinite' } }}
/>
```

Use `wave` or `waveRight` for one arm and `doubleWave` for both. The `waveRightHeld` and `doubleWaveHeld` variants end with the arms raised. Set `holdOnComplete: true` to keep that pose after playback. Other social presets include `fistPump`, `shimmy`, `salute` and `bow`. The `idleCurious`, `idleNod`, `idleFidget`, `idleGreeting` and `idlePeek` accents play once and return to rest. Use `sitRelaxed` for a sit, pause and stand. Use `walkLite` for the walking head and leg tracks.

Use `playback.speed` to change the pace of a full sprint. For example, `animation={{ preset: 'sprint', playback: { iterations: 'infinite', speed: 1.5 } }}` runs at 1.5×. Update the multiplier without changing `trigger` to keep the current stride. The walking, running and sprinting cycles already alternate feet. Leave `alternate` off so the steps continue forward.

For a pose change, play `sit`, `slide` or `knockdown` once with `holdOnComplete: true`, then switch to `stand`, `crouch` or `revive` respectively. The matching joints meet at the same position. The three death variants also finish in a held pose when this flag is enabled.

In scripted duels, `punch`, `kick` and `melee` trigger the hit at the midpoint of the strike. Set `target.delayMs` when the scene supplies its own timing.

On a `leftArm` or `rightArm` track, set `armRoll: true` on a pose to turn the native hand and arm artwork along the shoulder-to-grip axis. The turn takes effect at that keyframe and keeps both attachment points in place. Sleeves follow the turn. Held objects keep their orientation relative to the arm’s swing.

Use `sampleAnimationSequence({ sequence, time })` from `/animation` to recover each part's pose at an authored time in milliseconds, including interpolation between keyframes. Editing a sampled pose leaves the sequence unchanged.

The image's `shadow` prop shows a ground shadow. The optional `shadow` field of an `AnimationSequence` sets its behavior:

| Sequence `shadow` | Behavior |
| --- | --- |
| `'static'` (default) | The shadow stays fixed. |
| `'projected'` | The shadow projects the body's transformations onto the ground, following horizontal motion and rotation. Used by the three death presets. |
| `'airborne'` | The shadow stays on the ground and shrinks and fades as the body moves above its resting height (negative body translation on the y-axis). Used by `jump`, `walkJumpSit`, `celebrate` and `jackpot`. |

Each animated group in the rendered SVG is named with `data-suifren-animation-part` (`body`, `head`, `leftArm`, `rightArm`, `leftLeg`, `rightLeg`, `tail` or `fin`). `ANIMATION_PART_PIVOTS` from `/animation` gives the point each part rotates around, in SVG units of the full-detail canvas. Equipping or replacing an accessory during playback synchronizes its limbs with the current pose. Switching between head and full detail or replacing the microphone arm also preserves playback time. When the last animation registration for a part is removed, its SVG element returns to its original transform. If React Strict Mode reattaches the same element, playback applies the current pose from that original transform.

Omit `animation` or pass `null` for a static image. Animations play once at their original speed by default. Set `playState` to control playback and change `trigger` to restart it. Both browser and frame-based playback resume from the paused position. Switching sequences during playback blends from the visible pose over 140 ms by default. The ground shadow follows the body until the blend ends. Set `transitionMs: 0` for an immediate cut. To display the last frame without motion, use `playState: 'paused'` with `startAt: 'end'`. A zero-duration sequence immediately clears its pose unless `holdOnComplete` is enabled. Import `AnimationConfig` and `PlaybackOptions` from `/animation`.

## Public exports

| Entry point | Exports |
| --- | --- |
| `@sugarcasino/suifrens-display-system` | External SVG image renderer and image props |
| `@sugarcasino/suifrens-display-system/embed` | `SuiFrenImage` for embedded SVG accessories |
| `@sugarcasino/suifrens-display-system/accessories` | Accessory catalogue, slot lookup and VIP crowns |
| `@sugarcasino/suifrens-display-system/animation` | Preset lookup, pose sampling, duration, playback normalization, part pivots, `clamp`, `nowMs` and animation types |
| `@sugarcasino/suifrens-display-system/battle` | Battle sprite, health bar and duel script hook |
| `@sugarcasino/suifrens-display-system/kits` | Runner and football outfit helpers |
| `@sugarcasino/suifrens-display-system/colors` | Color palette |
| `@sugarcasino/suifrens-display-system/attributes` | Ear gene mappings and skin, gesture and fin style values |
| `@sugarcasino/suifrens-display-system/expressions` | Shared expression lists |

In the `/battle` duel script hook, disabling a duel or turning off automatic playback during an automatic run stops playback and clears the running flag. Unmounting the hook cancels pending duel timers, including timers started by a manual restart.

## Documentation

- [Changelog](CHANGELOG.md)
- [Rendering and accessories skill](https://github.com/SugarCasino/agent-skills/tree/main/skills/suifrens-display)
- [Animation and duels skill](https://raw.githubusercontent.com/SugarCasino/agent-skills/main/skills/suifrens-animation/SKILL.md)

The included [agent skill](skills/suifrens-display-system/SKILL.md) loads its instructions from [SugarCasino/agent-skills](https://github.com/SugarCasino/agent-skills) at the commit pinned for this release. To install the full skills, run `npx skills add SugarCasino/agent-skills`.
