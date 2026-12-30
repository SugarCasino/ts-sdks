// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { InferBcsType } from '@mysten/bcs';
import type { GAME_DETAIL_BCS } from '../bcs/game-detail.js';
import type { GAME_DETAILS_SCHEMAS } from '../configs/games.js';
import type { GameDetailSchemaValueType, GameDetailValueType } from './game-details-schema.type.js';
import type { Game } from './game.type.js';

type ScalarGameDetail<TValueType extends GameDetailValueType> = TValueType extends 'u64' | 'u128'
	? bigint
	: TValueType extends 'float'
		? number
		: InferBcsType<(typeof GAME_DETAIL_BCS)[TValueType]>;

export type GameDetail<TValueType extends GameDetailSchemaValueType> =
	TValueType extends `vector<${infer TElementType extends GameDetailValueType}>`
		? Array<ScalarGameDetail<TElementType>>
		: ScalarGameDetail<TValueType & GameDetailValueType>;

export type GameDetails<TGame extends Game> = TGame extends Game
	? {
			[K in keyof (typeof GAME_DETAILS_SCHEMAS)[TGame]]: GameDetail<
				(typeof GAME_DETAILS_SCHEMAS)[TGame][K] & GameDetailSchemaValueType
			>;
		}
	: never;
