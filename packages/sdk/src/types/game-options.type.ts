// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { StandardGame } from './game.type.js';
import type {
	CoinflipTransactionOptions,
	KenoTransactionOptions,
	LimboTransactionOptions,
	PlinkoTransactionOptions,
	RangeTransactionOptions,
	SoccerTransactionOptions,
	WheelTransactionOptions,
	WithGame,
} from './transaction-options.type.js';

export type StandardGameTransactionOptionsRegistry = {
	coinflip: CoinflipTransactionOptions;
	keno: KenoTransactionOptions;
	limbo: LimboTransactionOptions;
	plinko: PlinkoTransactionOptions;
	range: RangeTransactionOptions;
	soccer: SoccerTransactionOptions;
	wheel: WheelTransactionOptions;
};

export type CreateGameBetOptions<TGame extends StandardGame = StandardGame> = {
	[Game in TGame]: WithGame<StandardGameTransactionOptionsRegistry[Game], Game>;
}[TGame];
