// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import type { Transaction } from '@mysten/sui/transactions';
import type { Game } from './game.type.js';
import type { SugarConfig } from './sugar-config.type.js';

export type WithPartner<T> = T & {
	partner?: string | undefined;
};

export type WithThrowOnError<T> = T & {
	throwOnError?: boolean | undefined;
};

export type WithConfig<T = unknown> = T & {
	config: SugarConfig;
};

export type WithClient<T> = T & {
	client: ClientWithCoreApi;
};

/** Adds an optional signal that aborts the reads. */
export type WithSignal<T = unknown> = T & {
	signal?: AbortSignal | undefined;
};

export type WithGame<T, TGame extends Game = Game> = T & {
	game: TGame;
};

export type WithCoinType<T = unknown> = T & {
	coinType: string;
};

/** Common sender and gas settings for every SDK-built transaction. */
export type TransactionSenderOptions = {
	owner: string;
	gasBudget?: Parameters<Transaction['setGasBudgetIfNotSet']>[0] | undefined;
};
