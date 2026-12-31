# `@sugarcasino/sdk`

Use this TypeScript SDK to build transactions for Sugar's provably fair casino games on Sui, SweetHouse pools, NFTs, and referral claims.

## Installation

Install Sugar SDK from npm.

```bash
npm install @sugarcasino/sdk@beta
```

Releases are published on the `beta` dist-tag. `@latest` does not yet point to a usable release. To pin a release, install its exact version, for example `npm install @sugarcasino/sdk@<version>`.

### Requirements

- Node.js `^24.0.0 || ^26.0.0`
- ESM project configuration (`"type": "module"`)
- `@mysten/sui@^3.2.0`
- `@mysten/bcs@^2.1.4`

Before updating an existing app's Mysten packages, check the release's peer dependencies, for example with `npm view @sugarcasino/sdk@beta peerDependencies`.

When moving an app to Sui 3, update every Mysten package that shares the Sui client, including dApp Kit if you use it. Follow the [Sui 3 migration guide](https://sdk.mystenlabs.com/sui/migrations/sui-3.0) for JSON-RPC and other API changes.

## Usage

```ts
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { sugar } from '@sugarcasino/sdk';

const client = new SuiGrpcClient({
	baseUrl: 'https://fullnode.testnet.sui.io:443',
	network: 'testnet',
}).$extend(sugar());

const tx = client.sugar.tx.createGameBet({
	game: 'coinflip',
	owner: '0x123',
	coinType: client.sugar.getConfig().coins.sui.coinType,
	stake: 1_000_000_000n,
	side: 'heads',
});

const base64 = await client.sugar.serializeTransactionToBase64({
	transaction: tx,
});
```

## Public exports

The package has three entrypoints:

- `@sugarcasino/sdk` for the extension factory, runtime client class, and core SDK types
- `@sugarcasino/sdk/games` for game-specific types
- `@sugarcasino/sdk/utils` for parsers, constants, and numeric helpers

You can pass `undefined` for the optional extension fields `config`, `partner`, and `cacheTtl`, and for optional transaction fields, even with `exactOptionalPropertyTypes` enabled. For example, `sugar({ partner: undefined })` and `createGameBet({ ...betOptions, betCount: undefined, metadata: undefined })` use the defaults. A nested configuration override you supply must still be valid.

```ts
import {
	sugar,
	SugarClient,
	SUGAR_COINS,
	SUPPORTED_SUI_NETWORKS,
	type SugarCoin,
	type SugarConfig,
	type SugarConfigOverrides,
	type SugarExtensionOptions,
	type SugarNetwork,
	type SugarPackage,
} from '@sugarcasino/sdk';
```

`SUGAR_COINS` is the readonly list `['sui', 'usdc']`, and `SugarCoin` is its element type. Iterate it instead of copying the coin keys. `SugarPackage` lists the keys of `config.packageIds`. `SugarConfig` is the resolved configuration that `getConfig()` returns, and `SugarConfigOverrides` is the `config` field of `SugarExtensionOptions`, the argument of `sugar()`.

The root entrypoint also exports the option types of the NFT, SweetHouse and referral transactions: `MintNftV1Options`, `DepositSweetHouseOptions`, `RedeemSweetHouseRequestOptions`, `ClaimOwnSweetHouseRedeemRequestAfterDelayOptions`, `ClaimReferralCommissionOptions` and `ClaimReferralLevelUpUsdRewardsOptions`.

Utilities:

```ts
import {
	DEFAULT_CACHE_TTL_MS,
	DEFAULT_GAS_BUDGET_MIST,
	DEFAULT_LIMBO_MULTIPLIER_SCALE,
	DEFAULT_QUERY_LIMIT,
	DEFAULT_RANGE_SCALE,
	fromMoveFloat,
	fromMoveI64,
	isMoveFloat,
	isMoveI64,
	optionalOptions,
	parseBetResultGame,
	parseCoinType,
	parseGameDetails,
	parseGameEvent,
	parseSugarEvent,
	RANGE_POINT_LIMIT,
	type SugarEvent,
	toBigInt,
	toU8,
	toU16,
	toU32,
} from '@sugarcasino/sdk/utils';
```

Behavior:

- `DEFAULT_QUERY_LIMIT` is `50`, the SDK default page size for paginated queries such as `getPvPCoinflipGames()`
- Transaction builders require safe integer numbers or `bigint` between `0` and `2^64 - 1` for base-unit amounts and bet counts. Other value types throw `TypeError`; fractional, unsafe or out-of-range values throw `RangeError`.
- `toBigInt(value)` accepts `bigint`, finite numbers, strings parsed by native `BigInt()`, and booleans. Numbers truncate toward zero (`5.9` becomes `5n` and `-0.9` becomes `0n`). String parsing accepts surrounding whitespace, empty or whitespace-only strings (zero), and hexadecimal, octal, and binary prefixes (for example, `'0x10'` becomes `16n`). Booleans convert to `1n` or `0n`. Invalid inputs throw `TypeError` and negative converted values throw `RangeError`.
- `toU8(value)`, `toU16(value)`, and `toU32(value)` use JavaScript `Number()` coercion and return integers in the inclusive ranges `0..255`, `0..65535`, and `0..4294967295`, respectively. For example, `' 2 '`, `'0x10'`, `'1e2'`, and `2n` convert to `2`, `16`, `100`, and `2`. Blank strings, failed coercions, and non-finite results throw `TypeError`. Booleans, `null`, fractional results, and out-of-range results throw `RangeError`.
- `fromMoveI64(value)` converts a generated Move `i64` wrapper, such as a float's `exp`, into a JavaScript `number` and throws `TypeError` when `bits` is not an unsigned integer string
- `fromMoveFloat(value)` converts a generated Move `Float` struct into a JavaScript `number`
- `isMoveI64(value)` and `isMoveFloat(value)` check whether an unknown value has the generated Move `i64` or float shape
- `parseCoinType(type)` extracts the normalized first generic coin type from a Move object type string, such as PvP Coinflip `Game<T>`, and throws `TypeError` when there is none
- `parseGameDetails({ game, gameDetails })` decodes standard `BetResultEvent.game_details` byte arrays into string, number, bigint, boolean, and address values and keeps the on-chain keys. Typed values with unread or non-canonical BCS bytes throw `TypeError`. A string value that is not exactly one BCS string is decoded as raw UTF-8. An unsupported `game` throws `RangeError`

The `@sugarcasino/sdk/games` subpath exports `COIN_SIDES`, `GAME_SETTINGS`, `GAMES`, `PVP_COINFLIP_ACTIONS`, `Game`, `StandardGame`, `PvPGame`, `CoinSide`, `PvPCoinflipAction`, `CreateGameBetOptions`, `CoinflipTransactionOptions`, `KenoTransactionOptions`, `LimboTransactionOptions`, `PlinkoTransactionOptions`, `RangeTransactionOptions`, `SoccerTransactionOptions`, `WheelTransactionOptions`, `CreatePvPCoinflipTransactionOptions`, `JoinPvPCoinflipTransactionOptions`, `CancelPvPCoinflipTransactionOptions`, `OpenPlaySessionOptions`, `EndPlaySessionOptions`, `PausePlaySessionOptions`, `ResumePlaySessionOptions`, `RevokePlaySessionOptions`, `PlaySessionAllowance`, `PlaySessionAllowanceStatus`, `PlaySessionAllowanceRef`, `PlaySessionBetOptions`, `PlaySessionCoinOptions`, `FoundPlaySession`, `GameParameters`, `GetGameParametersOptions`, `PvPCoinflipLobbyGame`.

`COIN_SIDES` is the readonly list `['heads', 'tails']`; `CoinSide` is its element type. `PVP_COINFLIP_ACTIONS` lists `['create', 'join', 'cancel']` and defines `PvPCoinflipAction`. Reuse these lists for validation and selectors.

`GAME_SETTINGS` maps each game to its `packageId`, the `SugarPackage` key of its package in `config.packageIds`, and to the generated `settingsKey` and `parameters` BCS structs stored under SweetHouse.

## Extension registration

### `sugar(options?)`

Creates a named Sui client extension, registered under `client.sugar` by default. It throws `RangeError` when the connected client network is not one of the SDK's supported Sui networks.

### Partner setup

Set `partner` to the wallet address that should receive on-chain attribution. A slug, label, or display name is invalid. The SDK prepends this address to the metadata of supported bets, and decoded event `metadata` then has it under the `partner` entry.

```ts
const client = new SuiGrpcClient({ baseUrl, network }).$extend(
	sugar({ partner: '0xpartner_wallet_address' }),
);

client.sugar;
```

You can rename the extension:

```ts
const client = new SuiGrpcClient({ baseUrl, network }).$extend(sugar({ name: 'games' }));

client.games.tx;
client.games.bcs;
```

## Config

`sugar(options?)` resolves config from:

- MVR-backed package names for generated game, referral, and core bindings
- The internal NFT V1 and play session package ids by network, plus optional package id overrides
- Internal supported coin metadata by network
- The connected client network
- The extension name

Supported override areas:

- `name`
- `partner`
- `cacheTtl`
- `config.packageIds`
- `config.objectIds`
- `config.coins`

Invalid configuration or missing price-info object IDs throw `TypeError`.

Use `config` to change the NFT V1 package id, override an MVR-backed package id, change singleton object ids or adjust `sui`/`usdc` coin metadata before the next SDK release. Game, referral, and core bindings use the deployed `@suigar/*` MVR names unless a `packageIds` entry overrides them. `packageIds.nftV1` and `packageIds.playSession` are set per network because MVR does not resolve them. Each coin entry includes its price-info object id. The default `sui` entry is TEST_SUI on testnet and native SUI on mainnet.

Both coin keys accept the same partial metadata shape. `decimals` must be an integer from 0 through 255, as in Sui coin metadata. When an override points `sui` and `usdc` at the same normalized coin type, client setup throws `TypeError` if their resolved metadata conflicts, including values inherited from network defaults. For an intentional alias, give both keys the same complete metadata, for example `coins: { sui: coinMetadata, usdc: coinMetadata }`, where `coinMetadata` holds the coin's type, decimals and price-info object ID.

```ts
coins?: {
	sui?: { coinType?: string; decimals?: number; priceInfoObjectId?: string };
	usdc?: { coinType?: string; decimals?: number; priceInfoObjectId?: string };
};
```

```ts
const client = new SuiGrpcClient({ network, baseUrl }).$extend(
	sugar({
		config: {
			coins: {
				usdc: {
					coinType: '0xPACKAGE::usdc::USDC',
					decimals: 6,
					priceInfoObjectId: '0xPYTH_PRICE_INFO',
				},
			},
		},
	}),
);
```

`cacheTtl` sets how long the SDK caches on-chain reads such as parsed game parameters, in milliseconds. It defaults to 30 minutes. The TTL starts when the load succeeds.

## Client API

The extension exposes:

- `getConfig()`
- `getGameParameters({ game, coinType, ...options })`
- `serializeTransactionToBase64({ transaction, ...options })`
- `getPvPCoinflipGames(options?)`
- `getPvPCoinflipGamesPage(options?)`
- `getPlaySessionAllowances({ owner })` and `getPlaySession({ owner, session })`, see [Play sessions](#play-sessions)
- `reset()`, which clears cached game parameters and the PvP registry lookup
- `bcs`
- `tx`
- `view`

### `getConfig()`

Returns the resolved SDK configuration for the connected network: `packageIds` (`nftV1`, `playSession` and any configured MVR package overrides), `objectIds`, and `coins`. It is useful when debugging.

```ts
const config = client.sugar.getConfig();
console.log(config.packageIds);
console.log(config.coins.sui.coinType);
```

### `getGameParameters({ game, coinType, ...options })`

Returns the on-chain `Parameters<T>` object for a supported game and coin type, with the return type inferred from `game`. `coinType` is required because each game has a separate parameters object per coin. An unsupported `game` rejects with `RangeError`.

The SDK reads the game's settings from the configured SweetHouse object, then fetches the coin-specific `Parameters<T>` object, and caches the parsed result for `cacheTtl`. Use it to display or validate current stake limits, house edge and game-specific config bounds.

Float fields such as `min_target_multiplier`, `max_target_multiplier`, `min_rtp`, and `max_rtp` come back as JavaScript numbers, as do floats nested in Keno, Plinko, Soccer and Wheel configs.

```ts
const parameters = await client.sugar.getGameParameters({
	game: 'coinflip',
	coinType: '0x2::sui::SUI',
});

console.log(parameters.min_stake);
```

Concurrent cached reads for the same game and coin share the pending request. Pass a `signal` to cancel your wait. Other callers can still receive the result, and the shared request can populate the cache.

Pass `ignoreCache: true` to refresh the on-chain read and replace the cached value. Earlier reads that are still pending can finish without overwriting or invalidating the refreshed entry.

### `serializeTransactionToBase64({ transaction, ...options })`

Builds a transaction with the configured Sui client and returns the bytes as base64, ready to send to a wallet, API or external signer.

```ts
const base64 = await client.sugar.serializeTransactionToBase64({
	transaction: tx,
});
```

### `getPvPCoinflipGames(options?)`

Lists unresolved PvP Coinflip games from the configured PvP registry for use in a lobby.

The SDK first requests game objects inline with `client.core.listDynamicFields()`. If that request fails, it retries the page without values and uses `client.core.getObjects()` to fetch the referenced games in bulk. An aborted request rejects before the fallback. When a match is joined and resolved, the Move contract removes the registry entry and deletes the live `Game` object.

Concurrent lobby reads share the registry ID lookup. Aborting one caller rejects only its wait; the lookup continues for the others. Each caller's signal also applies to its own page and bulk object requests. After `client.sugar.reset()`, the next lobby read fetches the registry ID again, even if an earlier lookup is still pending.

By default the lookup skips objects it cannot fetch or parse, including deleted games. Pass `throwOnError: true` to reject if any object fails.

Each entry has the parsed game fields plus a `coin_type` string derived from the Move object type.

`options` accepts supported `listDynamicFields()` options such as `limit`, `cursor` or `signal`. Without a `limit`, it returns the first `DEFAULT_QUERY_LIMIT` (`50`) entries.

```ts
import { DEFAULT_QUERY_LIMIT } from '@sugarcasino/sdk/utils';

const games = await client.sugar.getPvPCoinflipGames({
	limit: DEFAULT_QUERY_LIMIT,
});

for (const game of games) {
	console.log(game.id);
	console.log(game.coin_type);
}
```

```ts
const games = await client.sugar.getPvPCoinflipGames({
	limit: 20,
	throwOnError: true,
});
```

### `getPvPCoinflipGamesPage(options?)`

Returns one registry page as `{ games, cursor, hasNextPage }`, with the same options, parsing rules and 50-entry default as `getPvPCoinflipGames`. The default also applies when you pass only a cursor or abort signal. Use the cursor to continue even if every game on the page was skipped.

```ts
const first = await client.sugar.getPvPCoinflipGamesPage({ limit: 20 });
if (first.hasNextPage && first.cursor != null) {
	const next = await client.sugar.getPvPCoinflipGamesPage({ limit: 20, cursor: first.cursor });
	console.log(next.games);
}
```

## Transaction builders

Transaction builders live under `client.sugar.tx`.

### Standard games

Use `createGameBet({ game, ...options })` for:

- `coinflip`
- `keno`
- `limbo`
- `plinko`
- `range`
- `soccer`
- `wheel`

```ts
const tx = client.sugar.tx.createGameBet({
	game: 'coinflip',
	owner: '0x123',
	coinType: '0x2::sui::SUI',
	stake: 1_000_000_000n,
	side: 'tails',
});
```

Shared option shape:

- `owner: string`
- `coinType: string`
- `stake: number | bigint`
- `cashStake?: number | bigint`
- `betCount?: number | bigint`
- `metadata?: Record<string, string | number | boolean | bigint | Uint8Array | number[] | null | undefined>`
- `gasBudget?: number | bigint`
- `useGasCoin?: boolean`
- `session?: PlaySessionBetOptions`, see [Play sessions](#play-sessions)

Shared behavior:

- `stake` is the logical stake passed into the Move call
- `cashStake` controls the withdrawn balance and defaults to `stake`. An explicit `0` sets the withdrawn balance to zero.
- `betCount` defaults to `1`
- `metadata` is encoded into `keys` and `values` byte arrays. `Uint8Array` and `number[]` values are used as bytes, full 32-byte Sui address strings are hex-decoded, and every other value (including numbers and short hex strings such as `'42'` or `'0x10'`) is encoded as UTF-8 text of `String(value)`
- A `partner` configured with `sugar({ partner })` is prepended to metadata (see [Partner setup](#partner-setup))
- `metadata.partner` and `metadata.referrer` are reserved and ignored with a warning
- The SDK resolves the price info object from the configured supported-coin mapping
- Bet coin inputs are built from the owner's balance with Mysten coin intent helpers, using `coinType`, `cashStake`, and optional `useGasCoin`; omit `useGasCoin` to use Mysten's default behavior. Set `useGasCoin: false` when a sponsor pays the gas and the transaction spends native SUI: the gas coin belongs to the sponsor.
- The reward object is transferred back to `owner`

Error behavior:

- `RangeError` when `game` is unsupported
- `RangeError` when `coinType` is not in the resolved supported-coin config for the active network
- `RangeError` when a Coinflip `side` is neither `heads` nor `tails`
- `RangeError` when a Keno, Plinko, or Wheel `configId` is not a `u8` integer (`0..255`)
- `RangeError` when a Keno `picks` value is not a `u8` integer (`0..255`)
- `RangeError` when a Soccer `configId` or `shotZoneId` is not a `u8` integer (`0..255`), or its `countryId` is not a `u16` integer (`0..65535`)
- `TypeError` when those selection values are blank strings or do not convert to a finite number

Per-game options:

- `coinflip`: `side: 'heads' | 'tails'`
- `keno`: `configId: number`, `picks: number[]`
- `limbo`: `targetMultiplier: number`, `scale?: number`
- `plinko`: `configId: number`
- `range`: `leftPoint: number`, `rightPoint: number`, `outOfRange?: boolean`, `scale?: number`
- `soccer`: `configId: number`, `countryId: number`, `shotZoneId: number`
- `wheel`: `configId: number`

Examples:

```ts
const limboTx = client.sugar.tx.createGameBet({
	game: 'limbo',
	owner: '0x123',
	coinType: '0x2::sui::SUI',
	stake: 1_000_000_000n,
	targetMultiplier: 2.5,
});

const rangeTx = client.sugar.tx.createGameBet({
	game: 'range',
	owner: '0x123',
	coinType: '0x2::sui::SUI',
	stake: 1_000_000_000n,
	leftPoint: 25,
	rightPoint: 75,
	outOfRange: false,
});
```

Scaling:

- `limbo` converts `targetMultiplier` with `Math.round(targetMultiplier * scale)`. With the default scale `100` (`DEFAULT_LIMBO_MULTIPLIER_SCALE`), `2.5` becomes `250` on-chain
- `limbo` throws `RangeError` unless `scale` and the converted target multiplier are both positive safe integers
- `range` converts each point with `Math.round(value * scale)`. Converted points must satisfy `0 <= leftPoint < rightPoint <= RANGE_POINT_LIMIT` (the contract limit), or the builder throws `RangeError`
- With the default `range` scale `1_000_000` (`DEFAULT_RANGE_SCALE`), valid UI values are `0` to `100`. With `scale: 10_000_000`, they are `0` to `10`

### Play sessions

A play session lets a key held by your app place standard game bets without a wallet prompt. The player's wallet (the owner) signs one opening transaction. It creates the session's terms and, for each coin, a native Sui allowance bound to Sugar whose spender is the session key. Each bet then draws its stake from the owner's address balance through that allowance, and the game pays the owner. The session key only pays gas.

Play sessions are published on testnet only, where the SDK has default ids. On mainnet both ids are empty strings for now, so configure them before using play sessions:

```ts
const client = new SuiGrpcClient({ network, baseUrl }).$extend(
	sugar({
		config: {
			packageIds: { playSession: '0xPLAY_SESSION' },
			objectIds: { playSessionRegistry: '0xREGISTRY' },
		},
	}),
);
```

Open a session with the owner's wallet:

```ts
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

const sessionKey = new Ed25519Keypair();
const session = sessionKey.toSuiAddress();
const suiCoinType = client.sugar.getConfig().coins.sui.coinType;
// Expired sessions: other devices keep their live and paused sessions.
const earlier = (await client.sugar.getPlaySessionAllowances({ owner })).filter(
	(allowance) => allowance.status === 'expired',
);

const openTx = client.sugar.tx.playSession.open({
	owner,
	session,
	coins: [{ coinType: suiCoinType, stakeLimit: 10_000_000_000n, deposit: 2_000_000_000n }],
	expiresAtMs: Date.now() + 24 * 60 * 60 * 1000,
	revoke: earlier,
	gasFloat: 500_000_000n,
});
// Sign and execute openTx with the owner's wallet and wait for it, then:
const found = await client.sugar.getPlaySession({ owner, session });
// null once the session was revoked
if (found == null) throw new Error('No play session.');
const { termsId, allowances } = found;
```

`getPlaySession` needs only the owner and the session key's address, so the same call finds the session again later, for example after a page reload. It reads the owner's allowances for that session key and the terms from the transaction that opened them, and also finds a paused session, whose allowances have no spender, from the session key its terms name. `found.allowances` carry their `status`, and `found.expiresAtMs` tells whether the session still works: an expired session is still returned so that `revoke` can close it. When the key opened several sessions, the active one comes first, then a paused one.

- `coins` takes one entry per coin type, among the configured coins: another coin type throws `RangeError`. `stakeLimit` caps what the session may stake over its life; omit it for no limit.
- Session stakes draw only from the owner's address balance. By default the opening moves every coin object of each session coin into it, keeping in SUI coins the gas budget and `gasFloat`. `deposit` instead makes sure it holds at least that amount, and `deposit: 0` moves nothing.
- `expiresAtMs` is optional and defaults to 30 days from now. A session lasts 90 days at most: a later or past expiry throws `RangeError`.
- `gasFloat` sends SUI to the session key so that it can pay gas.
- `revoke` deletes earlier allowances in the same transaction. An owner holds one session per device: pause or resume it rather than opening another, and pass only the expired allowances to keep the other devices' sessions.
- `allowanceName` is the name of every allowance of the opening, which `play_session` checks to bind them to its terms. Each name starts with the 64 lowercase hex characters of the normalized session address without `0x`. The default adds 32 random hex characters. Custom names must start with the same prefix, fit in 128 UTF-8 bytes and be unique to each opening. `getPlaySessionAllowances` and `getPlaySession` read it back as `name`.
- `metadata` and the extension's `partner` are pinned in the terms and added to every bet of the session. A session bet cannot carry `partner` itself. Use at most eight pairs including the partner, with up to 64 bytes per encoded value. Pinned keys use 1 to 64 of `a-z`, `0-9` and `_`; any other key throws `TypeError`. `play_session` is reserved: `play_session` adds `play_session = "1"` to every session bet, after the pinned pairs.

Bet with the session key by passing `session` to `createGameBet`:

```ts
const betTx = client.sugar.tx.createGameBet({
	game: 'coinflip',
	owner,
	coinType: suiCoinType,
	stake: 1_000_000_000n,
	side: 'tails',
	metadata: { suigar_round_nonce: nonce },
	session: { address: session, termsId, allowances },
});
const result = await client.signAndExecuteTransaction({
	signer: sessionKey,
	transaction: betTx,
});
// A bet can execute and still fail on-chain without throwing.
if (result.$kind === 'FailedTransaction') {
	throw new Error(result.FailedTransaction.status.error?.message ?? 'Transaction failed.');
}
```

- `session` takes what `getPlaySession` returned; the bet spends the allowance of its coin type. A paused allowance aborts the bet.
- The transaction sender is the session key. `owner` stays the player: the stake comes from the owner's address balance and the payout goes to the owner.
- `cashStake: 0` makes a bet paid only by the owner's free bet.
- Metadata keys must be allowed by the session registry. Every other key aborts the bet. A value above 64 encoded bytes throws `RangeError`.
- The bet calls the game's `play_with_session`, which exists only in game package versions upgraded for play sessions.

Pause, resume and close:

```ts
// Session key, without a wallet prompt: pauses the allowances it holds. With `refund`, it also
// sends all of its SUI but the gas budget back to the owner.
const endTx = client.sugar.tx.playSession.end({ session, termsId, allowances });

// Owner's wallet: pauses the session too, or gives the same session key its paused allowances back.
const pauseTx = client.sugar.tx.playSession.pause({ owner, termsId, allowances });
const resumeTx = client.sugar.tx.playSession.resume({
	owner,
	termsId,
	allowances: allowances.filter((allowance) => allowance.status === 'paused'),
});

// Owner's wallet, at any time: deletes allowances, which closes their sessions for good.
const revokeTx = client.sugar.tx.playSession.revoke({ owner, allowances });
```

- `end` accepts only allowances the session key still holds: pass none to send only the `refund`. `refund.amount` sends a set amount instead. `end` has a 0.02 SUI gas budget by default; what it leaves unspent stays on the session key.
- `play_session` refuses to resume an expired or used-up allowance, and refuses `resume` while play sessions are paused for everyone. `end` and `pause` always work.
- Before `resume`, read `(await client.core.getAddressAliases({ address: session })).addressAliases.enabled`. When it is `true`, another key may sign for the session address: close the session and open one with a new key.
- `revoke` cannot return the SUI left on a session key: only that key can send it, with `end` and `refund`, also after the revocation.

`getPlaySessionAllowances({ owner })` lists the owner's play session allowances, live or paused, with `coinType`, `allowanceId`, `capId`, `status`, `spender` (`null` while paused), `stakeLimit`, `spent`, `expiresAtMs`, `name` and `openingDigest`, shared by the allowances of one opening. The status check prioritizes `expired` (from one minute before the expiry, so that a bet still lands in time), then `limit-reached`, then `paused` (spender `0x0`), otherwise `active`. Only paused allowances with remaining capacity qualify for resume. Both reads reject when an allowance cannot be read, so a read error never passes for a closed session.

### PvP games

#### PvP Coinflip

PvP Coinflip has its own builders under `client.sugar.tx.pvpCoinflip`:

- `createGame`
- `joinGame`
- `cancelGame`

Create:

```ts
const tx = client.sugar.tx.pvpCoinflip.createGame({
	owner: '0x123',
	coinType: '0x2::sui::SUI',
	stake: 1_000_000_000n,
	side: 'heads',
	isPrivate: false,
});
```

Join:

```ts
const tx = client.sugar.tx.pvpCoinflip.joinGame({
	maxStake: 1_500_000_000n, // 1.5 SUI in base units. For 1.5 USDC use 1_500_000n.
	owner: '0x123',
	coinType: '0x2::sui::SUI',
	gameId: '0xGAME_ID',
});
```

Cancel:

```ts
const tx = client.sugar.tx.pvpCoinflip.cancelGame({
	owner: '0x123',
	coinType: '0x2::sui::SUI',
	gameId: '0xGAME_ID',
});
```

PvP Coinflip create builds the stake coin from the owner's balance with Mysten coin intent helpers. Join derives the stake from `gameId` and uses the configured price info object id for `coinType`. Omit `useGasCoin` to use Mysten's default coin intent behavior, or set it to `false` when a sponsor pays the gas of a native SUI stake. Cancel does not build a bet coin or write metadata.

PvP Coinflip shared options:

- `owner: string`
- `coinType: string`
- `gasBudget?: number | bigint`

PvP Coinflip create/join shared options:

- `metadata?: Record<string, string | number | boolean | bigint | Uint8Array | number[] | null | undefined>`
- `useGasCoin?: boolean`

Action-specific options:

- `createGame`: `stake`, `side`, `isPrivate?`
- `joinGame`: `gameId`, `maxStake?`
- `cancelGame`: `gameId`

Error behavior:

- `createGame` throws `RangeError` when `side` is neither `heads` nor `tails`.
- `joinGame` throws `RangeError` when `coinType` is not in the resolved supported-coin config for the active network. When the transaction is built, it also throws `RangeError` if `coinType` differs from the lobby's coin or the stake exceeds `maxStake`.

### SweetHouse

SweetHouse public pool transaction builders live under `client.sugar.tx.sweetHouse`:

- `deposit`
- `redeemRequest`
- `claimOwnRedeemRequestAfterDelay`

Deposit:

```ts
const usdcType = client.sugar.getConfig().coins.usdc.coinType;

const deposit = client.sugar.tx.sweetHouse.deposit({
	owner: '0x123',
	coinType: usdcType,
	amount: 10_000_000n,
});
```

Redeem:

```ts
const redeem = client.sugar.tx.sweetHouse.redeemRequest({
	owner: '0x123',
	coinType: usdcType,
	amount: 10_000_000n,
});
```

Delayed fallback claim:

```ts
const claim = client.sugar.tx.sweetHouse.claimOwnRedeemRequestAfterDelay({
	owner: '0x123',
	coinType: usdcType,
	requestId: '0xREDEEM_REQUEST_ID',
});
```

Deposit amounts are in the underlying coin's base units, so `10_000_000n` is 10 USDC for the default USDC coin. Redeem request amounts are in the same pool's staked coin base units. Each builder resolves the core package id and SweetHouse shared object from SDK configuration. `deposit` transfers the returned staked coin to `owner`; `redeemRequest` spends staked coins from `owner` and creates a redeem request. `owner` must sign, and a delayed self-claim must be signed by the address that created the redeem request.

### Referral claims

Referrers can claim commission for any supported wager coin. They can also claim USD-denominated level-up rewards in the configured dollar coin (`coins.usdc`). Each builder sets `owner` as the transaction sender and transfers the claim coin to that address.

```ts
const commissionClaim = client.sugar.tx.referral.claimCommission({
	owner: '0xREFERRER',
	coinType: '0x2::sui::SUI',
});

const levelUpClaim = client.sugar.tx.referral.claimLevelUpUsdRewards({
	owner: '0xREFERRER',
});
```

The owner must sign, because the Move contract derives the referrer from the transaction sender. `claimLevelUpUsdRewards` supplies the configured USDC type and its Pyth price-info object automatically. A claim can still abort when no referrer or coin-specific balance exists, the rakeback pool lacks funds, or the oracle check fails.

`view.referral` simulates the full claim transaction and returns its payout without changing chain state:

```ts
const commissionAmount = await client.sugar.view.referral.getCommission({
	owner: '0xREFERRER',
	coinType: '0x2::sui::SUI',
});
const levelUpUsdcAmount = await client.sugar.view.referral.getLevelUpUsdRewards({
	owner: '0xREFERRER',
});
```

The deployed referral contract has no public balance getters. These reads run the same pool and oracle checks as a real claim, so they can fail for the same reasons, and the amount can change before execution. Any claim abort during simulation returns `0n`, whether nothing is claimable or a pool or oracle check fails. Invalid claim options and provider or network failures reject.

### NFT V1

#### Reading NFTs

- Use `packageIds.nftV1` as the network-specific NFT V1 package ID.
- Derive the owned-NFT type with `client.sugar.bcs.NftV1.typeTag({ package: client.sugar.getConfig().packageIds.nftV1 })` instead of constructing the Move type manually.
- Use `objectIds.nftV1Factory` to fetch the NFT V1 catalog with `content: true`, then decode it with `client.sugar.bcs.NftV1Factory.parse(object.content)`.
- Decode owned NFTs with `client.sugar.bcs.NftV1.parse(object.content)`.

#### Minting

Mint an NFT V1 to the transaction sender with a factory specification ID. When the transaction is built, it reads that specification's SUI price from the configured factory and resolves the NFT package and SweetHouse object from SDK configuration:

```ts
const transaction = client.sugar.tx.nftV1.mint({
	maxPrice: 1_000_000_000n, // Optional maximum in MIST, excluding gas.
	owner: accountAddress,
	specId: '0xNFT_SPEC_ID',
});
```

## BCS decoders

`client.sugar.bcs` has generated Move decoders for the PvP Coinflip game object, NFT V1 objects and Sugar event payloads:

- `PvPCoinflipGame`
- `BetResultEvent`
- `PvPCoinflipGameCreatedEvent`
- `PvPCoinflipGameResolvedEvent`
- `PvPCoinflipGameCancelledEvent`
- `ReferrerClaimCommissionBalanceEvent`
- `ReferrerClaimLevelUpUsdRewardsEvent`
- `RedeemRequestCreatedEvent`
- `NftV1Factory`
- `NftV1`

For the value parsers in `@sugarcasino/sdk/utils`, see [Public exports](#public-exports).

### Parse PvP Coinflip game objects

`PvPCoinflipGame` parses a game object's `content`. To fetch and parse one game:

```ts
const game = await client.sugar.bcs.PvPCoinflipGame.get({
	client,
	objectId: '0xGAME_ID',
});

console.log(game.json);
```

### Parse standard bet results

Execute the transaction with the Sui client's `signAndExecuteTransaction`, then wait for the finalized result with `include: { events: true }` before parsing. In this example, `client` is the configured SDK client, `accountAddress` is the connected wallet address, and `signer` is a wallet or keypair that implements the Sui signing interface. The example unwraps the core API union with `$kind`, `Transaction` and `FailedTransaction`, and decodes each event's `event.bcs`, which is consistent across transports:

```ts
const tx = client.sugar.tx.createGameBet({
	game: 'coinflip',
	owner: accountAddress,
	coinType: client.sugar.getConfig().coins.usdc.coinType,
	stake: 10_000_000n,
	side: 'heads',
});

const execution = await client.signAndExecuteTransaction({
	transaction: tx,
	signer,
});

if (execution.$kind === 'FailedTransaction') {
	throw new Error(
		`Transaction execution failed: ${execution.FailedTransaction.status.error?.message ?? 'No details provided.'}`,
	);
}

const finalResult = await client.waitForTransaction({
	digest: execution.Transaction.digest,
	include: {
		effects: true,
		events: true,
	},
});

if (finalResult.$kind === 'FailedTransaction') {
	throw new Error(
		`Transaction failed: ${finalResult.FailedTransaction.status.error?.message ?? 'No details provided.'}`,
	);
}

console.log(finalResult.Transaction.digest);

const transactionResult = finalResult.Transaction;

const betResults = [];

for (const event of transactionResult.events ?? []) {
	try {
		const decoded = client.sugar.bcs.BetResultEvent.parse(event.bcs);
		betResults.push(decoded);
	} catch {
		// Ignore non-BetResultEvent payloads.
	}
}
```

Parsed fields include:

- `player`
- `coin_type`
- `stake_amount`
- `unsafe_oracle_usd_coin_price`
- `adjusted_oracle_usd_coin_price`
- `outcome_amount`
- `game_details`
- `metadata`

`game_details` and `metadata` decode as `VecMap<string, vector<u8>>`-shaped data, so their values are byte arrays. `parseSugarEvent({ event })` from `@sugarcasino/sdk/utils` identifies and decodes a supported Sugar event in one step, and for a `BetResultEvent` also returns decoded, game-specific `gameDetails`.

```ts
import { parseSugarEvent } from '@sugarcasino/sdk/utils';

const sugarEvent = parseSugarEvent({ event });

if (sugarEvent && 'gameDetails' in sugarEvent) {
	console.log(sugarEvent.event.data.outcome_amount);
	if ('payout_amount' in sugarEvent.gameDetails) {
		console.log(sugarEvent.gameDetails.payout_amount);
	}
}
```

Coinflip details keep `player_bet` and `coin_outcome`; range details keep `roll_value`, `win`, and `payout_multiplier`.

`GameDetails<Game>` is a union of the supported games' detail shapes, so check a key with `in` before reading a field that not every game has. Calling `parseGameDetails` with a literal game such as `'coinflip'` returns that game's precise shape: `{ player_bet: string; coin_outcome: string }`.

`parseGameEvent` needs only `eventType` and `module`. For a bet result reported by the core module, it resolves the game from the module of the game witness, the first type argument, such as `coinflip::CoinFlip` in `core::BetResultEvent<0x…::coinflip::CoinFlip>`. `parseSugarEvent` accepts the same minimal `event`, with optional `bcs` bytes; it returns `null` when those bytes are missing.

Use `parseGameEvent({ event })` when you need only the normalized game and raw Move event name. It returns:

- `{ game: 'coinflip' | 'keno' | 'limbo' | 'plinko' | 'range' | 'soccer' | 'wheel', event: 'BetResultEvent' }` for standard bet result events
- `{ game: 'pvp-coinflip', event: 'BetResultEvent' | 'GameCreatedEvent' | 'GameResolvedEvent' | 'GameCancelledEvent' }` for PvP Coinflip events
- `null` for unsupported event names, unresolved games, or events outside `packageIds`

Both parsers identify Sugar events by module and event name. Any Move package can reuse those names, so when you parse events from transactions your application did not build, such as an event or transaction query, pass `packageIds` with the Sugar package addresses that define them (the core package and each game package). Events from other packages then return `null`, and the game is read from the event type alone: for a core bet result, the module of the game witness type argument, whose package must also be listed; for a PvP event, the defining module. The reported `module` is ignored, because the calling transaction chooses it.

`parseBetResultGame(eventType)` reads only the event type. For a `BetResultEvent` whose first type argument is a Sugar game's witness, it returns `{ game, packageId }`, where `packageId` is the normalized ID of the package that defines the witness; otherwise it returns `null`. Use it to tell the game of a bet result whose `module` you cannot trust and to check `packageId` against your Sugar package IDs.

### Parse SweetHouse redeem requests

SweetHouse emits `RedeemRequestCreatedEvent` when a redeem request is created. Its `request_id` is the ID that `client.sugar.tx.sweetHouse.claimOwnRedeemRequestAfterDelay` needs. Only the owner, `accountAddress`, signs:

```ts
const redeem = client.sugar.tx.sweetHouse.redeemRequest({
	owner: accountAddress,
	coinType: client.sugar.getConfig().coins.usdc.coinType,
	amount: 10_000_000n,
});

// Execute `redeem` and read `transactionResult` as in "Parse standard bet results".
const redeemRequests = [];

for (const event of transactionResult.events ?? []) {
	try {
		const decoded = client.sugar.bcs.RedeemRequestCreatedEvent.parse(event.bcs);
		redeemRequests.push({
			requestId: decoded.request_id,
			player: decoded.player,
			coinType: decoded.coin_type.name,
			amount: decoded.staked_amount,
			createdAtMs: decoded.created_at_ms,
		});
	} catch {
		// Ignore non-SweetHouse RedeemRequestCreatedEvent payloads.
	}
}
```

The decoded event contains `request_id`, `player`, `coin_type.name`, `staked_amount`, and `created_at_ms`. `staked_amount` is in the selected staked coin's base units.

## Documentation

For Sui client, transaction and network APIs, see the [Sui TypeScript SDK docs](https://sdk.mystenlabs.com/).

The package includes [an agent skill](skills/sugar-sdk/SKILL.md) that loads full instructions from [SugarCasino/agent-skills](https://github.com/SugarCasino/agent-skills) at the commit pinned for this release. It fetches references as needed.

Install the full skills with `npx skills add SugarCasino/agent-skills`.
