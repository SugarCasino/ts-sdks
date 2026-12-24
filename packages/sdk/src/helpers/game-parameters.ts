// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import { GAME_SETTINGS } from '../configs/games.js';
import { TypeName } from '../contracts/stdlib/type_name.js';
import type {
	Game,
	GameParameters,
	GameParameterValue,
	OnChainGameParameters,
	WithGame,
	WithSignal,
} from '../types/index.js';
import { fromMoveFloat, isMoveFloat } from '../utils/numeric.js';
import { optionalOptions } from './options.js';

/** Parses the schema selected by the game identifier. */
export function parseGameParameters<TGame extends Game>(
	options: WithGame<{ content: Uint8Array }, TGame>,
): OnChainGameParameters<TGame>;
export function parseGameParameters({
	game,
	content,
}: WithGame<{ content: Uint8Array }>): OnChainGameParameters<Game> {
	return GAME_SETTINGS[game].parameters.parse(content);
}

/**
 * Recursively converts generated Move float structs within game parameters to JavaScript numbers
 * while preserving on-chain integer strings.
 */
export function normalizeGameParameterValues<TGameParameters>(
	value: TGameParameters,
): GameParameterValue<TGameParameters>;
export function normalizeGameParameterValues(value: unknown): unknown {
	if (isMoveFloat(value)) {
		return fromMoveFloat(value);
	}

	if (Array.isArray(value)) {
		return value.map((item: unknown) => normalizeGameParameterValues(item));
	}

	if (typeof value === 'object' && value != null) {
		const normalized: Record<string, unknown> = {};
		for (const [key, item] of Object.entries(value)) {
			normalized[key] = normalizeGameParameterValues(item);
		}
		return normalized;
	}

	return value;
}

/**
 * Reads a game's settings object from SweetHouse, then that coin's `Parameters<T>` object, and
 * decodes it.
 */
export async function readGameParameters<TGame extends Game>({
	client,
	sweetHouseObjectId,
	game,
	settingsKeyType,
	coinType,
	signal,
}: WithSignal<{
	client: ClientWithCoreApi;
	sweetHouseObjectId: string;
	game: TGame;
	settingsKeyType: string;
	coinType: string;
}>): Promise<GameParameters<TGame>> {
	const requestOptions = optionalOptions({ signal });
	const {
		object: { objectId },
	} = await client.core.getDynamicObjectField({
		parentId: sweetHouseObjectId,
		name: {
			type: settingsKeyType,
			bcs: GAME_SETTINGS[game].settingsKey.serialize({ dummy_field: false }).toBytes(),
		},
		...requestOptions,
	});

	const { object } = await client.core.getDynamicObjectField({
		parentId: objectId,
		name: {
			type: TypeName.name,
			bcs: TypeName.serialize({
				name: coinType.replace(/^0x/u, ''),
			}).toBytes(),
		},
		include: { content: true },
		...requestOptions,
	});

	if (object?.content == null) {
		throw new Error(`Missing parameters object content for ${game} and coin type ${coinType}`);
	}

	return normalizeGameParameterValues(parseGameParameters({ game, content: object.content }));
}
