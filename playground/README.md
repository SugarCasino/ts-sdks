# Sugar Playground

This Next.js app runs on Sui `testnet` and uses UI styles and theme tokens based on the Sugar frontend. It imports the client extension from `@sugarcasino/sdk`, game option types from `@sugarcasino/sdk/games`, and parsing helpers from `@sugarcasino/sdk/utils`. Wallet integration uses `@mysten/dapp-kit-core`, `@mysten/dapp-kit-react`, and `@mysten/sui`.

## Pages

- Standard game route: `/standard?game=coinflip`
- PvP route: `/pvp?game=pvp-coinflip&action=create`
- `/nft` reads the configured factory and shows which NFT specifications the connected wallet owns directly.
- Referral route: `/referral`, which simulates and submits commission and level-up USD reward claims for the connected referrer wallet

## Game controls

Game routes read the selection from the query string. They have:

- Shared supported-coin selector using `client.sugar.getConfig().coins`
- Connected-wallet balance cards for every supported coin type
- Per-game form components for standard and PvP Coinflip flows
- Standard game forms that use `client.sugar.getGameParameters({ game, coinType })` for live on-chain stake ranges, game-specific bounds and Keno/Plinko/Soccer/Wheel config selection
- Open settings at the top right of either controls card to inspect the typed result of `getGameParameters({ game, coinType })`. The dialog shows the lookup request, raw payload, available configs, and expandable details for standard games and PvP Coinflip.
- The PvP selector lists `pvp-coinflip` first. Join and cancel cards use `client.sugar.getPvPCoinflipGamesPage()` and each lobby's `coin_type` for coin selection and display. Both pickers show the exact stake for configured coins. Other currencies appear in base units with joining disabled. Public lobbies are visible before you connect a wallet. A toggle lets you join private lobbies. **Load more lobbies** appends the next registry page, even when the current filters hide every loaded lobby. If the provider returns a missing or repeated continuation cursor, the picker keeps the previously loaded lobbies and displays an error. **Refresh** starts again from the first page. The cancel list shows only the connected wallet's lobbies. Selecting a cancel card uses its on-chain coin type for both the code preview and the signed transaction, including coins outside the header selector. Select a lobby again after switching clients or if the selected lobby disappears from the wallet’s list. Cards use a compact multi-column layout and show the creator's side and privacy status. Selecting a join lobby fills the copyable game ID and sets the preview and transaction's `maxStake` to the reviewed amount in base units. Select the lobby again after reloading the page.

## Transactions and events

- Live transaction-builder code preview
- Copyable NFT lookup and referral read/claim code previews that mirror the calls used by their respective routes
- The transaction execution card reads the connected wallet state from Mysten dApp Kit.
- Decoding of `BetResultEvent`, `PvPCoinflipGameCreatedEvent`, `PvPCoinflipGameResolvedEvent`, and `PvPCoinflipGameCancelledEvent`
- Oracle price formatting with `fromMoveFloat` and unified event decoding with `parseSugarEvent` from `@sugarcasino/sdk/utils`
- Shared persistent event table across route and game changes

## Development

The playground inherits the workspace's strict checks from `../tsconfig.shared.json`, including `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and `noPropertyAccessFromIndexSignature`. Its local configuration retains Next.js bundler resolution and disables declaration emission.

From the repository root:

```bash
pnpm install
pnpm turbo run dev --filter='./playground'
```

Then open [http://localhost:3000](http://localhost:3000).

The app resolves the workspace-local `@sugarcasino/sdk` package through `workspace:^`. Use the root Turbo command to build the SDK dependency graph with `build:ci` before starting the app command.

GitHub Pages deploys the static export from `main`. Pull requests build under `/preview` and check the exported 404 link, manifest, and logos. Manual runs on other branches validate the build.

Build the static export and preview it locally:

```bash
pnpm turbo run build --filter='./playground'
pnpm --dir playground start
```

Open the preview on port 3000. To preview a Pages deployment under a subpath, set the same `BASE_PATH` for both commands and open that path in the browser. Run `pnpm --dir playground run test:export` after building, with the same `BASE_PATH`, to check the exported files.

Local checks:

```bash
pnpm --dir playground run lint
pnpm --dir playground run lint:fix
pnpm --dir playground run typecheck
pnpm --dir playground test
```

## Notes

Input parsers use `TypeError` for malformed stake, bet-count, and Keno-pick values, and `RangeError` for stake precision limits and bet counts below one. Transaction and resource failures remain generic errors.

- After a transaction executes, the app refreshes the active wallet's balance for each SDK-supported coin.
- The NFT page uses `client.core.listOwnedObjects()` with the SDK-configured NFT type, decodes objects with the SDK's NFT BCS helpers, and excludes NFTs held in a Kiosk. Ownership lookup follows continuation cursors across empty pages and reports an error if the provider requests another page with a missing or repeated cursor.
- The referral page uses `client.sugar.view.referral` to simulate claimable amounts. A zero or unavailable amount disables its claim action; submitted claims are built through `client.sugar.tx.referral` and refresh afterward. Its copyable code preview includes both claimable-amount reads and unsigned claim builders.
- Stake inputs use human values such as `1` or `2.5` and are converted to atomic on-chain units before transaction creation where the selected action requires a stake.
- Standard game stake fields show the current on-chain min and max range for the selected coin, and the form clamps valid stake inputs to the exact bounds on blur. The PvP create form applies its live minimum on blur.
- Standard games expose optional bet count; leave it empty to use the SDK default of `1`. The Keno form uses the selected board’s maximum for the active coin. Soccer uses the selected configuration’s stake range, falling back to the game-wide bounds when that range is unavailable. Wheel uses the active coin’s spin limit across all its configurations.
- Limbo clamps `targetMultiplier` to the on-chain `min_target_multiplier` and `max_target_multiplier` bounds. `getGameParameters({ game, coinType })` requires the selected coin type and returns those fields as JavaScript numbers.
- Range clamps inputs to the on-chain zone-size limits for the active scale. The field description shows the current RTP bounds.
- Keno, Plinko, Soccer, and Wheel switch to live config options when those on-chain parameters are available. The selector offers only playable configs and replaces a missing or disabled selection when another config is playable. These games block wallet approval when the loaded settings contain no playable configuration. If settings are unavailable, you can still enter the config ID manually.

- Limbo uses the exported SDK default multiplier scale, so the form shows how `targetMultiplier` is converted with `Math.round(targetMultiplier * scale)`.
- Range point inputs are human values, not pre-scaled integers. The form derives the allowed max from the exported SDK constants `RANGE_POINT_LIMIT / scale`, so the default SDK scale allows `0` to `100`.
- For SDK pagination, import `DEFAULT_QUERY_LIMIT` from `@sugarcasino/sdk/utils` instead of hard-coding `50`; both lobby methods use it when called without arguments. Pass it as `limit` alongside the returned `cursor` when loading another page.
- The browser console logs the full decoded event payloads.
