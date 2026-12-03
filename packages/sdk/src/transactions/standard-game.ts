// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import type {
	StandardGame,
	StandardGameTransactionOptionsRegistry,
	WithConfig,
	WithGame,
	WithPartner,
} from '../types/index.js';
import { buildCoinflipTransaction } from './coinflip.js';
import { buildKenoTransaction } from './keno.js';
import { buildLimboTransaction } from './limbo.js';
import { buildPlinkoTransaction } from './plinko.js';
import { buildRangeTransaction } from './range.js';
import { buildSoccerTransaction } from './soccer.js';
import { buildWheelTransaction } from './wheel.js';

const STANDARD_GAME_BET_BUILDERS: {
	[TGame in StandardGame]: (
		options: WithConfig<WithPartner<StandardGameTransactionOptionsRegistry[TGame]>>,
	) => Transaction;
} = {
	coinflip: buildCoinflipTransaction,
	keno: buildKenoTransaction,
	limbo: buildLimboTransaction,
	plinko: buildPlinkoTransaction,
	range: buildRangeTransaction,
	soccer: buildSoccerTransaction,
	wheel: buildWheelTransaction,
};

/** Routes a standard game bet to its game's transaction builder. */
export function buildStandardGameBet<TGame extends StandardGame>(
	options: WithConfig<WithPartner<WithGame<StandardGameTransactionOptionsRegistry[TGame], TGame>>>,
): Transaction {
	if (!Object.hasOwn(STANDARD_GAME_BET_BUILDERS, options.game)) {
		throw new RangeError(`Unsupported game: ${(options as { game?: string })?.game}`);
	}
	return STANDARD_GAME_BET_BUILDERS[options.game](options);
}
