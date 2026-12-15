# @sugarcasino/suifrens-display-system

## 1.0.0-beta.8

### Patch Changes

- [#146](https://github.com/SugarCasino/ts-sdks/pull/146) [`bd9da24`](https://github.com/SugarCasino/ts-sdks/commit/bd9da24741f28c493e5674ae51e2f2d11326e865) - Build from the committed generated assets and presets: the package build no longer regenerates them.

## 1.0.0-beta.7

### Major Changes

- [#142](https://github.com/SugarCasino/ts-sdks/pull/142) [`19105bf`](https://github.com/SugarCasino/ts-sdks/commit/19105bf6cd878e6cb8cdaeae6c2d4e81b3166615) - `SuiFrenBattleSprite` takes its health bar as one optional `healthBar` prop, typed `MinecraftHealthBarProps`, in place of `health`, `maxHealth`, `label` and `healthBarProps`. Omit `healthBar` to render the sprite without a health bar.

  `MinecraftHealthBar` treats a `maxHealth` below 0 as 0, and draws empty hearts when no health is left.

### Minor Changes

- [#141](https://github.com/SugarCasino/ts-sdks/pull/141) [`f2886ef`](https://github.com/SugarCasino/ts-sdks/commit/f2886efb25803c612d2e451311077f930db767b9) - Export `SUIFREN_GESTURES`, `BULLSHARK_FIN_STYLES` and the `SuiFrenGesture` type from `/attributes`, and `normalizePlayback`, `clamp`, `nowMs` and the `NormalizedPlayback` type from `/animation`.

### Patch Changes

- [#138](https://github.com/SugarCasino/ts-sdks/pull/138) [`dfc176e`](https://github.com/SugarCasino/ts-sdks/commit/dfc176e35b2becb3f902d9aa45674dafe8dccd36) - The README installs `@sugarcasino/suifrens-display-system@beta`, because npm `latest` has no usable release yet.

## 0.1.0-beta.6

### Patch Changes

- [#110](https://github.com/SugarCasino/ts-sdks/pull/110) [`8d36c86`](https://github.com/SugarCasino/ts-sdks/commit/8d36c86e81813a5d48a833ce3fc6cc7103adabdd) - Lighten the embed bundle and rendered markup.

  - The `/embed` entry no longer bundles the VIP crown accessory list.
  - Nested expression `<svg>` elements drop the repeated `xmlns` (the root keeps it), Bullshark Dizzy drops its unused `version`, `x` and `y`, and Capy Dizzy, Goofy and Grimace gain the canvas `viewBox` like the other expressions. Rendering is unchanged.
  - Internal reorganization of animation, accessory, kit and battle helpers. Rendering, timing and public exports are unchanged.

- [#112](https://github.com/SugarCasino/ts-sdks/pull/112) [`269b069`](https://github.com/SugarCasino/ts-sdks/commit/269b069308b06a3a1f115434136f123aad20d0af) - Formatting only: blank lines between top-level declarations and module constants at the top of their files.

## 0.1.0-beta.5

### Minor Changes

- [#107](https://github.com/SugarCasino/ts-sdks/pull/107) [`c5fa722`](https://github.com/SugarCasino/ts-sdks/commit/c5fa722cde12c55278ee080ba199e04d677969d0) - Export `SoccerTeamPattern` and tighten asset handling.

  - Export `SoccerTeamPattern`, the type of the already public `SoccerTeamKit.pattern`, from `@sugarcasino/suifrens-display-system/kits`.
  - The external renderer ignores accessory names that only match inherited object keys, such as `constructor`, instead of using them as asset sources.
  - The README warns that `renderOptions.assetSrc` loads any URL and must not come from untrusted input.
  - Internal: remove an unused pivot override path and simplify element registration. Rendering is unchanged.

### Patch Changes

- [#102](https://github.com/SugarCasino/ts-sdks/pull/102) [`43e322f`](https://github.com/SugarCasino/ts-sdks/commit/43e322fd8872b0acf1e7085723418ca02670bef7) - Name animated parts in the markup (breaking), lighten the markup and fix rendering bugs.

  - **Breaking (rendered SVG markup):** animated groups are named with `data-suifren-animation-part="<part>"` instead of detected from their transform matrix. This covers every native body, head, arm, leg, tail and fin group and the matching limb groups in built-in accessory artwork. Custom SVG content must add the attribute to its animated groups. Identity transforms (`matrix(1, 0, 0, 1, 0, 0)`) and the groups that only held them are removed. Rendering and animation look the same.
  - Remove the `_d5cbb1` key from `COLORS` and the SuiFren color types; it duplicated Chino and rendered an invalid fill. Use `d5cbb1`.
  - `useDuelScript` no longer restarts the duel on every render when an inline `script` object keeps the same steps.
  - `SuiFrenBattleSprite` generates its hit-flash filter id per instance, referenced as `url("#…")`, so sprites on one page no longer share a DOM id.
  - `MinecraftHealthBar` rounds a fractional `hearts` value down once and uses that count to draw the hearts and split health. Whole counts are unchanged.
  - Smaller markup: path data loses redundant whitespace, and character and accessory artwork lose unused `id` attributes. Referenced ids (clip paths, filters, kit templates, symbol fragments, accessory limb groups) stay. Rendering is unchanged.
  - Runner kit artwork drops `data-runner-kit`, goth boots use `data-suifren-boot-side` instead of `data-boot-side`, and the kit pattern slot placeholder becomes `data-suifren-pattern-slot`, which is replaced before rendering.

- [#95](https://github.com/SugarCasino/ts-sdks/pull/95) [`2f84da6`](https://github.com/SugarCasino/ts-sdks/commit/2f84da68ac77605565cf8f9532e6dbdd424a3a32) - Bundled agent skill links point to a fixed `SugarCasino/agent-skills` commit per release instead of the moving `main` branch.

## 0.1.0-beta.4

### Minor Changes

- [#68](https://github.com/SugarCasino/ts-sdks/pull/68) [`7ea7f9f`](https://github.com/SugarCasino/ts-sdks/commit/7ea7f9f8f588acb18fdadf815e48c7439bbf95f0) - Fix animation playback edge cases and rename a shadow mode.

  - Keep newly registered parts in phase with playback, retain elapsed fallback time and settle zero-duration sequences.
  - Restore SVG transforms on detach, so reattaching in React Strict Mode applies the animation pose once.
  - Rename the `AnimationSequence.shadow` mode `falling` to `projected`; update custom sequences. Death presets look the same.

### Patch Changes

- [#67](https://github.com/SugarCasino/ts-sdks/pull/67) [`7afa405`](https://github.com/SugarCasino/ts-sdks/commit/7afa4053503ed282b51929a372a0e401e3ab1e76) - Cancel manual duel timers on unmount and stop active duels when disabled or automatic playback is turned off.

- [#66](https://github.com/SugarCasino/ts-sdks/pull/66) [`7c9e750`](https://github.com/SugarCasino/ts-sdks/commit/7c9e750e906e707fa1d1bf952aa5f530795de25e) - Apply species-specific transforms consistently to SVG accessories and kits.

- [#27](https://github.com/SugarCasino/ts-sdks/pull/27) [`b5dc1f6`](https://github.com/SugarCasino/ts-sdks/commit/b5dc1f656f5ed281bf2d841aff98539566d151eb) - Name the rendering settings for soccer labels, runner bibs, gestures, and shadows, and the defaults for battle and animation playback.

- [#45](https://github.com/SugarCasino/ts-sdks/pull/45) [`36e8b65`](https://github.com/SugarCasino/ts-sdks/commit/36e8b654a43136de0ddc6100cc004a7dc08a316a) - Keep the built-in GLOBAL soccer kit when a resolved kit object is passed back to the resolver or rendered.

- [#83](https://github.com/SugarCasino/ts-sdks/pull/83) [`eb78fc1`](https://github.com/SugarCasino/ts-sdks/commit/eb78fc1ad4662cd93449831a313b7d3406f12d4f) - Centralize the SVG animation-part and gesture attributes and the transformed-group selector.

  Reuse the shared SVG canvas dimensions in expression rendering and accessory symbol generation.

  Use the original gesture names in the SVG `data-suifren-gesture` attribute. Select `thumbs_up` and `thumbs_down` in place of `thumbs-up` and `thumbs-down`.

- [#85](https://github.com/SugarCasino/ts-sdks/pull/85) [`b9dd669`](https://github.com/SugarCasino/ts-sdks/commit/b9dd6690bdb61ef1f01558058277fecedfeba41c) - Make validation of the published root export and its TypeScript declarations more resilient to slow cold imports.

## 0.1.0-beta.3

### Patch Changes

- [#18](https://github.com/SugarCasino/ts-sdks/pull/18) [`726554e`](https://github.com/SugarCasino/ts-sdks/commit/726554e6d30782e0fda9b625c1e17c5b9891658d) - Keep renderer-generated identifiers independent of custom soccer kit properties.

## 0.1.0-beta.2

### Minor Changes

- [#10](https://github.com/SugarCasino/ts-sdks/pull/10) [`bd82b92`](https://github.com/SugarCasino/ts-sdks/commit/bd82b929a971a548ec14c685f7fc53c3a08778c3) - Use the root SuiFrenImage for both species and replace `SuiFrenImageInline` from `/image-inline` with `SuiFrenImage` from `/embed`. Replace /types imports with the corresponding feature entry or the root for image props. The animation entry exposes preset lookup and duration helpers alongside animation types. Species renderers, their props and low-level animation controls are now internal.

  Support `renderOptions.viewport` in both image renderers. VIP crowns use their catalogue framing unless an explicit viewport overrides it, including when a custom image URL is supplied.

## 0.1.0-beta.1

### Minor Changes

- [#8](https://github.com/SugarCasino/ts-sdks/pull/8) [`bc67254`](https://github.com/SugarCasino/ts-sdks/commit/bc67254144235c711a473841b2d69f2d5e1015e7) - Keep the Bullshark tail anchored to the torso as it swings and bring the mirrored left leg closer to the body during Goalkeeper Crab.

  Keep the Bullshark tail tucked against the torso, anchor the rear leg at the hip, and keep both species within the image frame throughout all three death animations. The landing poses settle over a ground shadow that follows the direction of each fall.

  Keep both characters fully visible during Knockdown / Get Up.

  Add the optional `shadow` sequence field with `static`, `falling`, and `airborne` modes. Jumps now cast a smaller, lighter shadow as the character rises.

## 0.0.1-beta.0

### Patch Changes

- [#3](https://github.com/SugarCasino/ts-sdks/pull/3) [`514628b`](https://github.com/SugarCasino/ts-sdks/commit/514628bb3fe99d53d2ea61e137133d6756076d1b) - Publish the SDK, MCP server, and Suifrens display library under the `@sugarcasino` npm scope. Update installations and imports to `@sugarcasino/sdk`, `@sugarcasino/mcp`, and `@sugarcasino/suifrens-display-system`, including their existing subpaths.

- [#2](https://github.com/SugarCasino/ts-sdks/pull/2) [`4cf7ebd`](https://github.com/SugarCasino/ts-sdks/commit/4cf7ebd680f475c36f11b0a5ae129d7b39e8a8f0) - Keep accessory animation registration and soccer kit resolution correctly typed, including SVG refs and custom kits. Treat null and undefined optional rendering inputs as absent, and reuse a stable empty accessory-slot map for both species. Public exports and accessory artwork are unchanged.

  Load deferred animation presets from their registered catalogue, sharing each catalogue load across requests and retrying failed loads independently.
