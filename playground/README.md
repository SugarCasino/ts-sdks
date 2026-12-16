# Sugar Playground

This Next.js app runs on Sui `testnet` and uses UI styles and theme tokens based on the Sugar frontend. It imports the client extension from `@sugarcasino/sdk`, game option types from `@sugarcasino/sdk/games`, and parsing helpers from `@sugarcasino/sdk/utils`. Wallet integration uses `@mysten/dapp-kit-core`, `@mysten/dapp-kit-react`, and `@mysten/sui`.

## Pages

- `/standard?game=coinflip`: standard games
- `/pvp?game=pvp-coinflip&action=create`: PvP games
- `/session`: opens, pauses, resumes and closes a play session, see [Play sessions](#play-sessions)
- `/nft`: reads the configured factory and shows which NFT specifications the connected wallet owns directly
- `/referral`: simulates and submits commission and level-up USD reward claims for the connected referrer wallet

Without a connected wallet, the header's **Create passkey wallet** button creates a [`@sugarcasino/passkey-wallet`](../packages/passkey-wallet) wallet and connects it. An existing passkey connects from **Connect Wallet**. It asks for the passkey once when the wallet has a play session on chain, in any browser, and twice otherwise: one passkey signature leaves several candidate addresses, and `onConnect` picks the one that opened a session.

## Game controls

Game routes read the selection from the query string and have:

- A shared supported-coin selector using `client.sugar.getConfig().coins`
- Connected-wallet balance cards for every supported coin type
- Per-game form components for standard and PvP Coinflip flows
- Standard game forms that use `client.sugar.getGameParameters({ game, coinType })` for live on-chain stake ranges, game-specific bounds and Keno/Plinko/Soccer/Wheel config selection
- A settings button at the top right of either controls card to inspect the typed result of `getGameParameters({ game, coinType })`. The dialog shows the lookup request, raw payload, available configs, and expandable details for standard games and PvP Coinflip.
- The PvP selector lists `pvp-coinflip` first. Join and cancel cards use `client.sugar.getPvPCoinflipGamesPage()` and each lobby's `coin_type` for coin selection and display. Both pickers show the exact stake for configured coins. Other currencies appear in base units with joining disabled. Public lobbies are visible before you connect a wallet. A toggle lets you join private lobbies. **Load more lobbies** appends the next registry page, even when the current filters hide every loaded lobby. If the provider returns a missing or repeated continuation cursor, the picker keeps the previously loaded lobbies and displays an error. **Refresh** starts again from the first page. The cancel list shows only the connected wallet's lobbies. Selecting a cancel card uses its on-chain coin type for both the code preview and the signed transaction, including coins outside the header selector. Selecting a join lobby fills the copyable game ID and sets the preview and transaction's `maxStake` to the reviewed amount in base units. Select a lobby again after reloading the page, after switching clients, or if it disappears from the wallet's list. Cards use a compact multi-column layout and show the creator's side and privacy status.

## Play sessions

A play session lets a browser-held session key place standard bets without a wallet prompt. The `/session` page shows a form until the wallet has a session in this browser, then that session: one session per wallet per browser.

- The form maps to `client.sugar.tx.playSession.open()`: per Sugar coin, a switch, a stake limit (`stakeLimit`, empty for none) and a playable balance (`deposit`, empty for the SDK default that moves the coin's objects into the address balance, where session stakes draw from); a duration in minutes (`expiresAtMs`, empty for the SDK default of 30 days; 90 days at most); the SUI sent to the session key for gas (`gasFloat`); and pinned `key=value` pairs (`metadata`) added to every bet.
- **Open session** creates a session key with `@mysten/webcrypto-signer`, deletes the wallet's expired play session allowances (`revoke`), and signs with the wallet. Each device keeps its own session, live or paused; the SDK gives each opening's allowances a random name. The key is a non-extractable WebCrypto key kept in this browser's IndexedDB through `idb-keyval` (`sugar-playground:session-keys`): it signs here and cannot be exported. Beside each key, `sugar-playground:session-activity` keeps when it last signed. On load, the page finds the session again, live or paused, with `client.sugar.getPlaySession({ owner, session })` for each key used in the last 24 hours: the session of a key idle longer shows under **Other devices**. **Other devices** lists the wallet's other live and paused sessions, each with a **Revoke** button signed by the wallet.
- The session lists the status of each allowance and what it has staked against its limit. **Pause** signs `client.sugar.tx.playSession.end()` with the session key, without a wallet prompt, and keeps the key and its SUI. **Resume** signs `client.sugar.tx.playSession.resume()` with the wallet for the same key. **Close** signs `client.sugar.tx.playSession.revoke()` with the wallet, then has the session key refund its remaining SUI to the owner (`end` with `refund: { owner }`), and deletes the key once the chain shows the session gone.

On `/standard`, the **Bet with the play session** switch is enabled when the connected wallet has a running session in this browser for the selected coin. When it is on, the bet passes `session` (the session key's address and what `getPlaySession` returned) to `client.sugar.tx.createGameBet()` and the session key signs and executes it through the app's Sui client. The stake comes from the owner's address balance and the payout goes to the owner. The code preview shows the `session` option and the session-key signing.

The playground uses the SDK's testnet play session ids. The env vars below replace them, for example with a local deployment:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUGAR_PLAY_SESSION_PACKAGE_ID` | Optional `config.packageIds.playSession` |
| `NEXT_PUBLIC_SUGAR_PLAY_SESSION_REGISTRY_ID` | Optional `config.objectIds.playSessionRegistry` |
| `NEXT_PUBLIC_SUGAR_GAME_PACKAGE_IDS` | Optional `game=packageId` pairs separated by commas, such as `coinflip=0x…,limbo=0x…`, for standard game packages with `play_with_session`. Without them, session bets target the MVR names `@suigar/<game>`. |
| `NEXT_PUBLIC_SUI_GRPC_URL` | Optional gRPC URL that replaces `https://fullnode.testnet.sui.io:443` |

Next.js inlines these values at build time, so restart the dev server or rebuild after you change them.

To try play sessions against a local `sui-fork` of testnet, put the ids of your local deployment in `playground/.env.local`:

```bash
NEXT_PUBLIC_SUI_GRPC_URL=http://127.0.0.1:9001
NEXT_PUBLIC_SUGAR_PLAY_SESSION_PACKAGE_ID=0x…
NEXT_PUBLIC_SUGAR_PLAY_SESSION_REGISTRY_ID=0x…
NEXT_PUBLIC_SUGAR_GAME_PACKAGE_IDS=coinflip=0x…
```

`sui-fork` sends no CORS headers, so the browser needs a local proxy that adds them, here on port 9001 in front of the fork's 9000. Then start the playground with `pnpm turbo run dev --filter='./playground'`. Use the **Sign in with Passkey** wallet: it executes through the playground's client, so through `NEXT_PUBLIC_SUI_GRPC_URL`. Extension wallets execute through their own RPC, which is the real testnet.

## Transactions and events

- A live transaction-builder code preview
- Copyable NFT lookup and referral read/claim code previews that mirror the calls used by their respective routes
- The transaction execution card reads the connected wallet state from Mysten dApp Kit.
- Standard bets signed by a play session key, see [Play sessions](#play-sessions)
- Decoding of `BetResultEvent`, `PvPCoinflipGameCreatedEvent`, `PvPCoinflipGameResolvedEvent`, and `PvPCoinflipGameCancelledEvent`
- Oracle price formatting with `fromMoveFloat` and unified event decoding with `parseSugarEvent` from `@sugarcasino/sdk/utils`
- An event table that persists across route and game changes

## Development

The playground inherits the workspace's strict checks from `../tsconfig.shared.json`, including `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and `noPropertyAccessFromIndexSignature`. Its local configuration retains Next.js bundler resolution and disables declaration emission.

From the repository root:

```bash
pnpm install
pnpm turbo run dev --filter='./playground'
```

Then open [http://localhost:3000](http://localhost:3000).

The app resolves the workspace-local `@sugarcasino/sdk` package through `workspace:^`. Use the root Turbo command to build the SDK dependency graph with `build` before starting the app command.

GitHub Pages deploys the static export from `main`. Manual runs on other branches validate the build, and the Turborepo workflow builds it on pull requests.

Build the static export and preview it locally:

```bash
pnpm turbo run build --filter='./playground'
pnpm --dir playground start
```

The preview serves on port 3000. To preview a Pages deployment under a subpath, set the same `BASE_PATH` for both commands and open that path in the browser.

Local checks:

```bash
pnpm --dir playground run lint
pnpm --dir playground run lint:fix
pnpm --dir playground run typecheck
pnpm --dir playground test
```

## Notes

- Input parsers use `TypeError` for malformed stake, bet-count, and Keno-pick values, and `RangeError` for stake precision limits and bet counts below one. Transaction and resource failures remain generic errors.
- After a transaction executes, the app refreshes the active wallet's balance for each SDK-supported coin.
- The NFT page uses `client.core.listOwnedObjects()` with the SDK-configured NFT type, decodes objects with the SDK's NFT BCS helpers, and excludes NFTs held in a Kiosk. Ownership lookup follows continuation cursors across empty pages and reports an error if the provider requests another page with a missing or repeated cursor.
- The referral page uses `client.sugar.view.referral` to simulate claimable amounts. A zero or unavailable amount disables its claim action; submitted claims are built through `client.sugar.tx.referral` and refresh afterward. Its copyable code preview includes both claimable-amount reads and unsigned claim builders.
- Stake inputs use human values such as `1` or `2.5` and are converted to atomic on-chain units before transaction creation where the selected action requires a stake.
- Standard game stake fields show the current on-chain min and max range for the selected coin, and the form clamps valid stake inputs to the exact bounds on blur. The PvP create form applies its live minimum on blur.
- Standard games expose optional bet count; leave it empty to use the SDK default of `1`. The Keno form uses the selected board's maximum for the active coin. Soccer uses the selected configuration's stake range, falling back to the game-wide bounds when that range is unavailable. Wheel uses the active coin's spin limit across all its configurations.
- Limbo clamps `targetMultiplier` to the on-chain `min_target_multiplier` and `max_target_multiplier` bounds. `getGameParameters({ game, coinType })` requires the selected coin type and returns those fields as JavaScript numbers.
- Range clamps inputs to the on-chain zone-size limits for the active scale. The field description shows the current RTP bounds.
- Keno, Plinko, Soccer, and Wheel switch to live config options when those on-chain parameters are available. The selector offers only playable configs and replaces a missing or disabled selection when another config is playable. These games block wallet approval when the loaded settings contain no playable configuration. If settings are unavailable, you can still enter the config ID manually.
- Limbo uses the exported SDK default multiplier scale, so the form shows how `targetMultiplier` is converted with `Math.round(targetMultiplier * scale)`.
- Range point inputs are human values, not pre-scaled integers. The form derives the allowed max from the exported SDK constants `RANGE_POINT_LIMIT / scale`, so the default SDK scale allows `0` to `100`.
- For SDK pagination, import `DEFAULT_QUERY_LIMIT` from `@sugarcasino/sdk/utils` instead of hard-coding `50`; both lobby methods use it when called without arguments. Pass it as `limit` alongside the returned `cursor` when loading another page.
- The browser console logs the full decoded event payloads.
