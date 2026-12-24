// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { playV2, playWithSession } from '../contracts/plinko/plinko.js';
import type { PlinkoTransactionOptions, WithConfig, WithPartner } from '../types/index.js';
import { toU8 } from '../utils/numeric.js';
import { buildSharedStandardGameBetTransaction } from './shared.js';

export function buildPlinkoTransaction(
	options: WithConfig<WithPartner<PlinkoTransactionOptions>>,
): Transaction {
	const configId = toU8(options.configId);

	return buildSharedStandardGameBetTransaction({
		options,
		play: playV2,
		playWithSession,
		packageId: options.config.packageIds.plinko,
		gameArgs: [configId],
	});
}
