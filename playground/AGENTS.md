# Playground agent instructions

`@sugarcasino/sdk-playground` is a private Next.js app that demonstrates the public SDK. The [workspace instructions](../AGENTS.md) also apply. Current pages and wallet flows are in the [README](README.md).

## Commands

```bash
# Start the dev server
pnpm --dir playground run dev
# Production build
pnpm --dir playground run build
```

## Configuration

- Keep the Next.js settings for bundler resolution and DOM libraries in `tsconfig.json`.
- Optional app props can accept explicit `undefined` when passed between components.
- Preserve the app's testnet configuration.
- Read optional `NEXT_PUBLIC_*` settings with literal `process.env['NAME']` reads in `lib/dapp-kit.ts`. Next.js does not inline dynamic lookups. Without them, keep the SDK's testnet defaults.

## SDK integration

- Use `sugar()` on the existing client.
- Import only from the public `@sugarcasino/sdk`, `@sugarcasino/sdk/games` and `@sugarcasino/sdk/utils` entrypoints. Do not import SDK internals.
- Do not copy transaction builders into the app.
- Send standard bets through `client.sugar.tx.createGameBet`.
- Send play session bets through `createGameBet({ session })`. The session keypair signs them and `playSession.end` (pause, or refund on close); the wallet signs `playSession.open`, `resume` and `revoke`.
- One session per wallet per browser: while a stored key has a live or paused session, offer Pause, Resume and Close, never Open.
- Use dedicated properties such as `client.sugar.tx.pvpCoinflip` for PvP flows.
- Read join and cancel lobbies with `getPvPCoinflipGamesPage()`.
- Keep the continuation available when local filters hide a whole page.
- Refresh replaces the accumulated results.
- Prefer SDK constants and numeric helpers over copied defaults.
- Use `bigint` for on-chain amounts. Convert human-readable stake inputs to atomic units at the UI boundary.
- Configure partner wallet attribution through `sugar({ partner })`.
- Pass plain application values as transaction metadata.
- Use `client.sugar.getConfig()` for supported coins and object ids.
- Use the SDK's BCS helpers for object and event decoding.
- Keep code previews in sync with the public SDK APIs, ESM requirements, explicit network selection and `@mysten/sui/grpc` setup.
- Read the [SDK instructions](../packages/sdk/AGENTS.md) before changing SDK source to support a playground feature.
