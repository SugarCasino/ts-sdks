// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { playV2 } from '../contracts/coinflip/coinflip.js';
import type { CoinflipTransactionOptions, WithConfig, WithPartner } from '../types/index.js';
import { buildSharedStandardGameBetTransaction } from './shared.js';

export function buildCoinflipTransaction(
	options: WithConfig<WithPartner<CoinflipTransactionOptions>>,
): Transaction {
	return buildSharedStandardGameBetTransaction(
		options,
		'coinflip',
		playV2,
		options.config.packageIds.coinflip,
		[options.side === 'tails'],
	);
}
