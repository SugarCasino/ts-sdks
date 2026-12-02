// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { PvPCoinflipAction, StandardGame } from './game.type.js';
import type {
	CoinflipTransactionOptions,
	KenoTransactionOptions,
	LimboTransactionOptions,
	PlinkoTransactionOptions,
	PvPCoinflipTransactionOptions,
	RangeTransactionOptions,
	SoccerTransactionOptions,
	WheelTransactionOptions,
	WithGame,
} from './transaction-options.type.js';

type WithoutConfig<T> = Omit<T, 'config'>;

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
	[Game in TGame]: WithGame<WithoutConfig<StandardGameTransactionOptionsRegistry[Game]>, Game>;
}[TGame];

export type PvPCoinflipGameOptions<Action extends PvPCoinflipAction> = WithoutConfig<
	PvPCoinflipTransactionOptions<Action>
>;
