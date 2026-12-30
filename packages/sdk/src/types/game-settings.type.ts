// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { InferBcsType } from '@mysten/bcs';
import type { SuiClientTypes } from '@mysten/sui/client';
import type { GAME_SETTINGS } from '../configs/games.js';
import type { Game } from './game.type.js';
import type { MoveFloat } from './move-float.type.js';
import type { WithCoinType, WithGame } from './transaction-options.type.js';

type OnChainGameParametersRegistry = {
	[TGame in Game]: InferBcsType<(typeof GAME_SETTINGS)[TGame]['parameters']>;
};

export type GameParameterValue<TValue> = TValue extends MoveFloat
	? number
	: TValue extends Array<infer TItem>
		? Array<GameParameterValue<TItem>>
		: TValue extends object
			? { [TKey in keyof TValue]: GameParameterValue<TValue[TKey]> }
			: TValue;

export type OnChainGameParameters<TGame extends Game> = OnChainGameParametersRegistry[TGame];

/** Consumer-ready parameters with generated Move float values decoded to numbers. */
export type GameParameters<TGame extends Game> = GameParameterValue<OnChainGameParameters<TGame>>;

/** Options for reading parameters. `coinType` is required because parameters are coin-specific. */
export type GetGameParametersOptions<TGame extends Game = Game> = WithGame<
	WithCoinType<
		SuiClientTypes.CoreClientMethodOptions & {
			ignoreCache?: boolean | undefined;
		}
	>,
	TGame
>;
