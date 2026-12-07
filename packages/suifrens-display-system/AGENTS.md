# Suifrens agent instructions

`@sugarcasino/suifrens-display-system` is an ESM-only React library for rendering and animating Suifrens. The [workspace instructions](../../AGENTS.md) also apply.

## Commands

```bash
# Regenerate assets and presets, then build
pnpm --dir packages/suifrens-display-system run build
# Build without regeneration
pnpm --dir packages/suifrens-display-system run build:ci
# Regenerate and format all generated files
pnpm --dir packages/suifrens-display-system run codegen
# Run after building: distribution tests import dist/
pnpm --dir packages/suifrens-display-system run test
# Check Storybook and examples with their package dependency
pnpm turbo run build test typecheck --filter='./packages/suifrens-display-system/examples/*' --filter='./packages/suifrens-display-system/storybook'
```

## Package structure

- `tsdown` builds public entry points, declarations and SVG assets into `dist/`.

| Path | Contents |
| --- | --- |
| `src/types/*.type.ts` | Shared types |
| `src/helpers/animation/`, `accessories/`, `appearance/`, `battle/`, `kits/` | Domain helpers |
| `src/utils/` | Generic utilities |
| `src/animation/` | Animation state and playback |
| `src/animation/presets/` | Animation catalogues and their resolver |
| `src/components/shared/` | Character patterns and gestures |
| `src/components/capy/`, `src/components/bullshark/` | Species shapes and pattern selection |
| `src/accessories/` | Accessory artwork |

- Re-export public types from the entry for their feature.
- Keep types used by one component below that component's imports.

## Public API and compatibility

- Expose the shared image renderer at the package root.
- Expose the standalone SVG renderer at `/embed`.
- Keep species renderers internal.
- Check both species, React 18.2 and 19 refs, and embedded and external SVG rendering.
- Cover public props, types, animations and asset URLs.
- Keep Storybook and the Fastify example using built public exports.

## Generated files

- Edit authored sources and regenerate assets with the package scripts.
- Do not hand-edit `dist/`. Do not copy compiled files into consumers.

## Naming

- React component filenames: PascalCase.
- Other module filenames: kebab-case.
- Exported data constants and catalogues: `UPPER_SNAKE_CASE`.
- Functions and hooks: `camelCase`.
- Components and types: `PascalCase`.
- Hexadecimal color literals: lowercase, including palette keys without `#`, in source, SVGs, tests and examples.

## Animation presets

- To add a deferred catalogue, register its module path (without the extension) and export name in `scripts/generate-preset-catalogues.ts`.
- Give each preset a unique name across catalogues.
- Run `codegen:presets` after changing a catalogue.

Generated output in `src/generated/presets/`:

- `catalogues.ts`: presets for synchronous lookups.
- `loaders.ts`: maps preset names to on-demand imports.

## Accessory artwork

- Name limb groups that follow a body part with `data-suifren-animation-part`. Animation does not detect parts from transforms.
- Single-layer assets use one SVG.
- Layered assets use a folder with `default.svg` and optional `body.svg`, `left.svg` and `right.svg`.
- Crowns have their own viewport.
- Kits use SVG templates.
- Run `codegen:assets` after changing accessory artwork.

Generated output in `src/generated/accessory-assets/`:

- `svg/`: generated SVGs.
- `manifest.ts`: maps accessory names to their URLs.
- `embedded-layers.ts` and `crown-data-urls.ts`: used by embedded rendering.
- `crown-urls.ts`: used by external rendering for VIP crowns.
- `kit-templates.ts`: used by both renderers for customizable outfits.

Accessory codegen runs directly with Node and uses [SVGO](https://github.com/svg/svgo).

- Preserve IDs and group boundaries until limb extraction. Plugins such as `cleanupIds` and `collapseGroups` can break that step.
- Use SVGO visitors to select groups and create symbols.
- Use `prefixIds` for IDs, CSS and references.
- Keep SVG processing in the generator. Do not import runtime helpers from `src/` or manipulate XML with regular expressions.

## Storybook and visual review

- Show visual changes enlarged and at the size consumers will display them.
- Storybook controls must affect the preview.
- Write stories in CSF 4: `preview.meta({ ... })` from `.storybook/preview.js` and `meta.story({ ... })`.
- Component props: pass `component` to `preview.meta`.
- Species previews: use custom argument types.
- Fixed demos: use `preview.meta` without a component.
- Hide Controls for fixed demos and catalogue docs.
- Unit tests render a story with `Story.Component`, which applies the preview decorators.
- Storybook docgen reads `@typescript/typescript6` (`typescript.docgenSpecifier` in `.storybook/main.ts`) because TypeScript 7.0 has no docgen API. Remove both once the catalog uses TypeScript 7.1.

Browser tests:

```bash
# Install Chromium
pnpm --filter @sugarcasino/suifrens-storybook exec playwright install --only-shell chromium
# Full suite, including portrait screenshots
pnpm --filter @sugarcasino/suifrens-storybook test:coverage
```

- Run interactions and accessibility checks from the testing widget, or run the full suite.
- Reuse a running Storybook or dev server instead of starting another, and stop the servers you started once the check is done.
- Coverage output: `storybook/coverage/index.html`.

## Tests

- Keep behavior tests in `test/unit/`.
- Keep compiled export, declaration and asset checks in `test/distribution/`.
- Treat `dist/` as a dependency in Vitest so Node loads the compiled modules directly.
- Check each published entry point in a separate case to isolate import failures and timeout budgets.
- Keep Vitest's `threads` pool with per-file isolation enabled.
- The package typecheck covers source, scripts and tests.

## Release approval

- Before committing, pushing or opening a PR, present the package contents, check results and relevant renders for explicit owner approval of the current revision and scope.
