# Suifrens Storybook

Preview capys and bullsharks with different accessories and outfits. Use the story controls to try a gesture or play an animation.

In **Suifrens → Animations → Presets**, drag the Sprint speed slider to change the pace of both characters mid-stride. One-shot previews hold their final pose. Select **Replay** to watch them again.

## Setup

Run these commands from the repository root with the Node.js version in `.node-version` and the pnpm version in the root `package.json`:

```bash
pnpm install
pnpm --dir packages/suifrens-display-system run build
pnpm --filter @sugarcasino/suifrens-storybook dev
```

Open [http://localhost:6006](http://localhost:6006). If Storybook is already running on that port, use that instance.

Storybook imports the built library, so rerun the build command after editing library source.

## Static build

```bash
pnpm --filter @sugarcasino/suifrens-storybook build
```

The build writes the static site to `packages/suifrens-display-system/storybook/storybook-static/`.

## Checks

```bash
pnpm --filter @sugarcasino/suifrens-storybook typecheck
pnpm --filter @sugarcasino/suifrens-storybook storybook:doctor
pnpm --filter @sugarcasino/suifrens-storybook test
```

Browser tests need Chromium:

```bash
pnpm --filter @sugarcasino/suifrens-storybook exec playwright install --only-shell chromium
pnpm --filter @sugarcasino/suifrens-storybook test:stories
pnpm --filter @sugarcasino/suifrens-storybook test:visual
```

Run every test project with coverage:

```bash
pnpm --filter @sugarcasino/suifrens-storybook test:coverage
```

Open the coverage report at `packages/suifrens-display-system/storybook/coverage/index.html`.

See the [package README](../README.md) for the rendering API and public exports.
