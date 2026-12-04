# @sugarcasino/suifrens-display-system

## 0.1.0-beta.6

### Patch Changes

- [#110](https://github.com/SugarCasino/ts-sdks/pull/110) [`8d36c86`](https://github.com/SugarCasino/ts-sdks/commit/8d36c86e81813a5d48a833ce3fc6cc7103adabdd) - Reorganize internal helpers and lighten rendered markup.

  - Internal reorganization of animation, accessory, kit and battle helpers. Rendering, animation timing and public exports are unchanged.
  - The `/embed` entry no longer bundles the VIP crown accessory list.
  - Rendered expression markup is lighter: nested expression `<svg>` elements no longer repeat `xmlns` (the root `<svg>` keeps it), Bullshark Dizzy drops its unused `version`, `x` and `y` attributes, and Capy Dizzy, Goofy and Grimace gain the canvas `viewBox` like the other expressions. Rendering is unchanged.

- [#112](https://github.com/SugarCasino/ts-sdks/pull/112) [`269b069`](https://github.com/SugarCasino/ts-sdks/commit/269b069308b06a3a1f115434136f123aad20d0af) - Adds blank lines between top-level declarations and moves module constants to the top of their files. Behavior is unchanged.

## 0.1.0-beta.5

### Minor Changes

- [#107](https://github.com/SugarCasino/ts-sdks/pull/107) [`c5fa722`](https://github.com/SugarCasino/ts-sdks/commit/c5fa722cde12c55278ee080ba199e04d677969d0) - Clean up animation internals and export `SoccerTeamPattern`.

  - Internal animation cleanup with no change to rendering: removed an unused pivot override path and simplified element registration.
  - Export the `SoccerTeamPattern` type from `@sugarcasino/suifrens-display-system/kits`. It is the type of `SoccerTeamKit.pattern`, which was already public.
  - The external renderer ignores accessory names that only match inherited object keys, such as `constructor`, instead of passing them on as asset sources.
  - The README warns that `renderOptions.assetSrc` loads any URL, so it must not come from untrusted input.

### Patch Changes

- [#102](https://github.com/SugarCasino/ts-sdks/pull/102) [`43e322f`](https://github.com/SugarCasino/ts-sdks/commit/43e322fd8872b0acf1e7085723418ca02670bef7) - Lighten rendered markup and fix several rendering bugs, with one breaking markup change.

  - Remove the `_d5cbb1` key from `COLORS` and the SuiFren color types. It duplicated Chino (`d5cbb1`) and rendered an invalid fill. Use `d5cbb1` instead.
  - `useDuelScript` no longer restarts the duel on every render when it receives an inline `script` object whose steps have not changed.
  - `SuiFrenBattleSprite` gives each sprite its own hit-flash filter id, so several sprites on one page no longer share a DOM id. The filter id is now generated per instance and referenced as `url("#…")`.
  - `MinecraftHealthBar` rounds a fractional `hearts` value down once and uses that count both to draw the hearts and to split health between them. Whole heart counts behave as before.
  - **Breaking (rendered SVG markup):** Animated body parts are now named instead of detected from their transform matrix. Every native body, head, arm, leg, tail and fin group, and the matching limb groups in the built-in accessory artwork, carries `data-suifren-animation-part="<part>"`. Animation no longer recognises groups by matrix strings, so custom SVG content must name its animated groups with that attribute. Redundant identity transforms (`matrix(1, 0, 0, 1, 0, 0)`) and the groups that only held them are removed from the markup and the accessory artwork. Rendering and animation look the same.
  - Rendered markup is smaller: redundant whitespace inside path data is removed, and so are unused `id` attributes from the character and accessory artwork. Ids that are still referenced (clip paths, filters, kit templates, symbol fragments and accessory limb groups) are kept. Rendering is unchanged.
  - Rendered markup no longer carries `data-runner-kit` on runner kit artwork, and goth boots name their sides with `data-suifren-boot-side` instead of `data-boot-side`. The kit pattern slot placeholder is now `data-suifren-pattern-slot`; it is replaced before rendering and never appears in the output.

- [#95](https://github.com/SugarCasino/ts-sdks/pull/95) [`2f84da6`](https://github.com/SugarCasino/ts-sdks/commit/2f84da68ac77605565cf8f9532e6dbdd424a3a32) - Pin the bundled agent skill links to a fixed `SugarCasino/agent-skills` commit for each release instead of the moving `main` branch.

## 0.1.0-beta.4

### Minor Changes

- [#68](https://github.com/SugarCasino/ts-sdks/pull/68) [`7ea7f9f`](https://github.com/SugarCasino/ts-sdks/commit/7ea7f9f8f588acb18fdadf815e48c7439bbf95f0) - Fix animation playback edge cases and rename a shadow mode.

  - Keep newly registered parts in phase with playback, retain elapsed fallback time and settle zero-duration sequences.
  - Restore SVG transforms on detach so reattaching an element in React Strict Mode applies its animation pose only once.
  - Rename the `AnimationSequence.shadow` mode `falling` to `projected`. Update custom sequences to use the new name. The death presets retain their existing visuals.

### Patch Changes

- [#67](https://github.com/SugarCasino/ts-sdks/pull/67) [`7afa405`](https://github.com/SugarCasino/ts-sdks/commit/7afa4053503ed282b51929a372a0e401e3ab1e76) - Cancel manual duel timers on unmount and stop active duels when disabled or automatic playback is turned off.

- [#66](https://github.com/SugarCasino/ts-sdks/pull/66) [`7c9e750`](https://github.com/SugarCasino/ts-sdks/commit/7c9e750e906e707fa1d1bf952aa5f530795de25e) - Apply species-specific transforms consistently to SVG accessories and kits.

- [#27](https://github.com/SugarCasino/ts-sdks/pull/27) [`b5dc1f6`](https://github.com/SugarCasino/ts-sdks/commit/b5dc1f656f5ed281bf2d841aff98539566d151eb) - Name the rendering settings for soccer labels, runner bibs, gestures, and shadows, and the defaults for battle and animation playback.

- [#45](https://github.com/SugarCasino/ts-sdks/pull/45) [`36e8b65`](https://github.com/SugarCasino/ts-sdks/commit/36e8b654a43136de0ddc6100cc004a7dc08a316a) - Preserve the built-in GLOBAL soccer kit when a resolved kit object is passed back to the resolver or used for rendering.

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
