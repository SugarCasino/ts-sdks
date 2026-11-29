# @sugarcasino/suifrens-display-system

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
