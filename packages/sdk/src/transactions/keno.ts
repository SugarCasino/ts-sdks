// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { playV2, playWithSession } from '../contracts/keno/keno.js';
import type { KenoTransactionOptions, WithConfig, WithPartner } from '../types/index.js';
import { toU8 } from '../utils/numeric.js';
import { buildSharedStandardGameBetTransaction } from './shared.js';

export function buildKenoTransaction(
	options: WithConfig<WithPartner<KenoTransactionOptions>>,
): Transaction {
	const configId = toU8(options.configId);
	const picks = options.picks.map((pick) => toU8(pick));

	return buildSharedStandardGameBetTransaction({
		options,
		play: playV2,
		playWithSession,
		packageId: options.config.packageIds.keno,
		gameArgs: [configId, picks],
	});
}
