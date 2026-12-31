// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs, type BcsType } from '@mysten/sui/bcs';
import type { SuiClientTypes } from '@mysten/sui/client';
import { isValidStructTag, normalizeSuiAddress, parseStructTag } from '@mysten/sui/utils';
import { GAME_DETAIL_BCS } from '../bcs/game-detail.js';
import { assertGame, GAME_DETAILS_SCHEMAS } from '../configs/games.js';
import { BetResultEvent } from '../contracts/core/core.js';
import {
	GameCancelledEvent as PvPCoinflipGameCancelledEvent,
	GameCreatedEvent as PvPCoinflipGameCreatedEvent,
	GameResolvedEvent as PvPCoinflipGameResolvedEvent,
} from '../contracts/pvp-coinflip/pvp_coinflip.js';
import type { SugarEvent } from '../types/event.type.js';
import { GAMES } from '../types/game.type.js';
import type {
	BetResultGameDetails,
	Game,
	GameDetail,
	GameDetails,
	GameDetailSchemaValueType,
	GameDetailValueType,
	SugarGameEvent,
	WithGame,
} from '../types/index.js';
import { fromMoveFloat, isMoveFloat } from './numeric.js';

export type SugarEventParseOptions = {
	/**
	 * Sugar package addresses that may define the event and its game type argument. Without this
	 * option, only the module and event names are checked, so pass it when the event comes from a
	 * transaction your application did not build. With it, the game is read from the event type alone
	 * and the reported `module` is ignored, since the calling transaction chooses that value.
	 */
	packageIds?: Iterable<string> | undefined;
};

export type BetResultGame = {
	/** Game named by the witness module. */
	game: Game;
	/** Normalized ID of the package that defines the game witness. */
	packageId: string;
};

const textDecoder = new TextDecoder();
const MOVE_VECTOR_PREFIX = 'vector<';

/**
 * A `BetResultEvent` names its game through its first type argument, the game package's witness
 * type such as `coinflip::CoinFlip`. Only a Sugar game module counts.
 */
function betResultGame(tag: ReturnType<typeof parseStructTag>): BetResultGame | null {
	const [witness] = tag.typeParams;
	if (tag.name !== 'BetResultEvent' || typeof witness !== 'object') {
		return null;
	}
	const game = GAMES.find((known) => known === witness.module.replaceAll('_', '-'));
	return game == null ? null : { game, packageId: normalizeSuiAddress(witness.address) };
}

/**
 * Reads the game of a `BetResultEvent` from its witness type argument. Unlike the event's calling
 * module, which a wrapper call chooses, the type names the game for certain.
 *
 * @param eventType Move event type, such as `0x…::core::BetResultEvent<0x…::coinflip::CoinFlip>`.
 * @returns The game and its package ID, or `null` when the type names no Sugar game witness.
 */
export function parseBetResultGame(eventType: string): BetResultGame | null {
	return isValidStructTag(eventType) ? betResultGame(parseStructTag(eventType)) : null;
}

function fromPackages({
	tag,
	packageIds,
}: {
	tag: ReturnType<typeof parseStructTag>;
	packageIds: Iterable<string> | undefined;
}): boolean {
	if (packageIds == null) {
		return true;
	}
	const allowed = new Set([...packageIds].map((id) => normalizeSuiAddress(id)));
	const betResult = betResultGame(tag);
	return (
		allowed.has(normalizeSuiAddress(tag.address)) &&
		(betResult == null || allowed.has(betResult.packageId))
	);
}

/**
 * Resolves a supported Sugar event into its normalized SDK game and event name.
 *
 * This helper recognizes all supported Sugar event names in `GAME_EVENTS`. Standard
 * `BetResultEvent` payloads encode the game family through the reported event module or the module
 * of their game witness type argument, such as `coinflip::CoinFlip`, while PvP Coinflip events
 * resolve to the `pvp-coinflip` game id from their `pvp_coinflip` module.
 *
 * @param options.event Sui event returned by the core client.
 * @param options.packageIds Optional Sugar package addresses that the event type must come from.
 * @returns SDK game and raw Move event name, or `null` when the event name is unsupported, the game
 *   cannot be resolved or the event comes from a package outside `options.packageIds`.
 */
export function parseGameEvent(
	options: { event: Pick<SuiClientTypes.Event, 'eventType' | 'module'> } & SugarEventParseOptions,
): SugarGameEvent | null {
	const { event: suiEvent, packageIds } = options;
	const tag = parseStructTag(suiEvent.eventType);
	if (!fromPackages({ tag, packageIds })) {
		return null;
	}
	const { name: event } = tag;
	const module = suiEvent.module.replaceAll('_', '-');
	const genericGame = betResultGame(tag)?.game;
	// With an allowlist, trust only the event type: a core bet result names its game through its
	// witness type argument, and any other event belongs to the module that defines it.
	const typedGame =
		event === 'BetResultEvent'
			? tag.module === 'core'
				? genericGame
				: null
			: tag.module.replaceAll('_', '-');
	const game =
		packageIds == null
			? (GAMES.find((known) => known === module) ?? GAMES.find((known) => known === genericGame))
			: GAMES.find((known) => known === typedGame);
	if (!game) {
		return null;
	}
	if (event === 'BetResultEvent') {
		return { game, event };
	}
	if (
		game === 'pvp-coinflip' &&
		(event === 'GameCreatedEvent' ||
			event === 'GameResolvedEvent' ||
			event === 'GameCancelledEvent')
	) {
		return { game, event };
	}
	return null;
}

/**
 * Parses a supported Sugar event into the SDK's normalized event shape.
 *
 * This helper first resolves the emitted Move event to a Sugar `game` and event `type`, then
 * decodes the event BCS payload with the matching generated schema. For `BetResultEvent` payloads,
 * it also decodes `game_details` into game-specific application values under `gameDetails`.
 *
 * @param options.event Sui event returned by the core client with its BCS payload included.
 * @param options.packageIds Optional Sugar package addresses that the event type must come from.
 * @returns A decoded Sugar event with `{ game, event: { type, data } }`, plus `gameDetails` for
 *   `BetResultEvent`; or `null` when the event is unsupported, cannot be mapped to a Sugar game, or
 *   does not include a `Uint8Array` BCS payload.
 */
export function parseSugarEvent(
	options: {
		event: Pick<SuiClientTypes.Event, 'eventType' | 'module'> & { bcs?: Uint8Array | undefined };
	} & SugarEventParseOptions,
): SugarEvent | null {
	const { event: suiEvent } = options;
	const gameEvent = parseGameEvent(options);
	if (!gameEvent || !(suiEvent.bcs instanceof Uint8Array)) {
		return null;
	}

	switch (gameEvent.event) {
		case 'BetResultEvent': {
			const data = BetResultEvent.parse(suiEvent.bcs);
			return {
				game: gameEvent.game,
				event: { type: gameEvent.event, data },
				gameDetails: parseGameDetails({ game: gameEvent.game, gameDetails: data.game_details }),
			};
		}
		case 'GameCreatedEvent':
			return {
				game: gameEvent.game,
				event: {
					type: gameEvent.event,
					data: PvPCoinflipGameCreatedEvent.parse(suiEvent.bcs),
				},
			};
		case 'GameResolvedEvent':
			return {
				game: gameEvent.game,
				event: {
					type: gameEvent.event,
					data: PvPCoinflipGameResolvedEvent.parse(suiEvent.bcs),
				},
			};
		case 'GameCancelledEvent':
			return {
				game: gameEvent.game,
				event: {
					type: gameEvent.event,
					data: PvPCoinflipGameCancelledEvent.parse(suiEvent.bcs),
				},
			};
		default:
			throw new TypeError('Unsupported Sugar game event.', { cause: gameEvent satisfies never });
	}
}

/** Parses BCS bytes and rejects unread trailing bytes or a non-canonical encoding. */
function parseExactBcs<T extends Input, Input>({
	schema,
	bytes,
	valueType,
}: {
	schema: BcsType<T, Input>;
	bytes: Uint8Array;
	valueType: GameDetailSchemaValueType | 'string';
}): T {
	const parsed = schema.parse(bytes);
	const serialized = schema.serialize(parsed).toBytes();
	if (
		serialized.length !== bytes.length ||
		serialized.some((byte, index) => byte !== bytes[index])
	) {
		throw new TypeError(`Invalid BCS ${valueType} game detail value.`);
	}
	return parsed;
}

function parseStringGameDetail(value: Array<number>): string {
	const bytes = Uint8Array.from(value);

	try {
		return parseExactBcs({ schema: bcs.String, bytes, valueType: 'string' });
	} catch {
		// Some details are raw UTF-8 bytes rather than BCS strings.
		return textDecoder.decode(bytes);
	}
}

function normalizeBcsGameDetailValue({
	valueType,
	value,
}: {
	valueType: GameDetailValueType;
	value: ReturnType<(typeof GAME_DETAIL_BCS)[GameDetailValueType]['parse']>;
}): GameDetail<GameDetailValueType> {
	if (isMoveFloat(value)) {
		return fromMoveFloat(value);
	}
	if (
		(valueType === 'u64' || valueType === 'u128') &&
		(typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint')
	) {
		return BigInt(value);
	}
	return value;
}

function isGameDetailValueType(value: string): value is GameDetailValueType {
	return Object.hasOwn(GAME_DETAIL_BCS, value);
}

function parseVectorValueType(valueType: GameDetailSchemaValueType): GameDetailValueType | null {
	if (!valueType.startsWith(MOVE_VECTOR_PREFIX) || !valueType.endsWith('>')) {
		return null;
	}
	const elementType = valueType.slice(MOVE_VECTOR_PREFIX.length, -1);
	return isGameDetailValueType(elementType) ? elementType : null;
}

function parseGameDetail({
	valueType,
	value,
}: {
	valueType: GameDetailSchemaValueType;
	value: Array<number>;
}): GameDetail<GameDetailValueType> | Array<GameDetail<GameDetailValueType>> {
	if (valueType === 'string') {
		return parseStringGameDetail(value);
	}
	const elementType = parseVectorValueType(valueType);
	if (elementType) {
		const parsed = parseExactBcs({
			schema: bcs.vector(GAME_DETAIL_BCS[elementType]),
			bytes: Uint8Array.from(value),
			valueType,
		});
		return parsed.map((item) =>
			normalizeBcsGameDetailValue({ valueType: elementType, value: item }),
		);
	}
	if (isGameDetailValueType(valueType)) {
		// A length prefix of 1 turns the item into a one-item vector, which gives the schema union one
		// BCS type and still checks every byte.
		const [item] = parseExactBcs({
			schema: bcs.vector(GAME_DETAIL_BCS[valueType]),
			bytes: Uint8Array.from([1, ...value]),
			valueType,
		});
		return normalizeBcsGameDetailValue({ valueType, value: item! });
	}
	throw new TypeError(`Unsupported game detail type: ${valueType}`);
}

/**
 * Decodes `BetResultEvent.game_details` into plain application values.
 *
 * Use this only with the `game_details` field from a decoded `BetResultEvent`. Sugar stores those
 * entries as `VecMap<string, vector<u8>>`, so raw BCS decoding leaves each value as bytes. This
 * helper uses the provided `game` to narrow the known detail schema, parses each byte array into
 * the expected runtime type, and preserves the original on-chain keys in the returned object.
 * Unknown keys fall back to string decoding so newer detail fields remain readable by default.
 *
 * Call `parseGameEvent({ event })` first when you need to derive the matching `game` from the raw
 * `SuiClientTypes.Event` before decoding `decoded.game_details`.
 *
 * @param options Game and game details from a decoded `BetResultEvent`.
 * @returns An object with a null prototype containing decoded detail values. Use `Object.hasOwn` to
 *   check keys; unknown keys are decoded as strings, including names such as `__proto__`.
 */
export function parseGameDetails<TGame extends Game>(
	options: WithGame<
		{
			gameDetails: BetResultGameDetails;
		},
		TGame
	>,
): GameDetails<TGame>;
export function parseGameDetails({
	game,
	gameDetails,
}: WithGame<{ gameDetails: BetResultGameDetails }>): Record<
	string,
	ReturnType<typeof parseGameDetail>
> {
	assertGame(game);
	const schema: Record<string, GameDetailSchemaValueType> = GAME_DETAILS_SCHEMAS[game];
	return gameDetails.contents.reduce<Record<string, ReturnType<typeof parseGameDetail>>>(
		(parsedDetails, entry) => {
			const valueType = Object.hasOwn(schema, entry.key)
				? (schema[entry.key] ?? 'string')
				: 'string';
			parsedDetails[entry.key] = parseGameDetail({
				valueType,
				value: entry.value,
			});
			return parsedDetails;
		},
		// oxlint-disable-next-line typescript/no-unsafe-argument -- Object.create(null) is the intentional reduce seed.
		Object.create(null),
	);
}
