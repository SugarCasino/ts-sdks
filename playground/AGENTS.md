# Playground agent instructions

`@sugarcasino/sdk-playground` is a private Next.js app that demonstrates the public SDK.

See also the [workspace instructions](../AGENTS.md).

## Development

Keep the Next.js settings for bundler resolution and DOM libraries in `tsconfig.json`. Optional app props can accept explicit `undefined` when passed between components. See the [README](README.md) for the current pages and wallet flows.

```bash
pnpm --dir playground run dev
pnpm --dir playground run build
```

## SDK integration

- Use `sugar()` on the existing client and the public `@sugarcasino/sdk`, `@sugarcasino/sdk/games`, and `@sugarcasino/sdk/utils` entrypoints. Do not import SDK internals or copy transaction builders into the app.
- Standard bets go through `client.sugar.tx.createGameBet`; PvP flows use dedicated properties such as `client.sugar.tx.pvpCoinflip`.
- Read join and cancel lobbies with `getPvPCoinflipGamesPage()`. Keep the continuation available when local filters hide a whole page. Refresh replaces the accumulated results.
- Prefer SDK constants and numeric helpers over copied defaults. Use `bigint` for on-chain amounts, converting human-readable stake inputs to atomic units at the UI boundary.
- Configure partner wallet attribution through `sugar({ partner })`, and pass plain application values as transaction metadata.
- Use `client.sugar.getConfig()` for supported coins and object ids, and the SDK's BCS helpers for object and event decoding.
- Preserve the app's testnet configuration. Keep code previews in sync with the public SDK APIs, ESM requirements, explicit network selection and `@mysten/sui/grpc` setup.
- Read the [SDK instructions](../packages/sdk/AGENTS.md) before changing SDK source to support a playground feature.
