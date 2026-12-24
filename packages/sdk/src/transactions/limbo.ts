// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { playV2, playWithSession } from '../contracts/limbo/limbo.js';
import type { LimboTransactionOptions, WithConfig, WithPartner } from '../types/index.js';
import { DEFAULT_LIMBO_MULTIPLIER_SCALE } from '../utils/constants.js';
import { buildSharedStandardGameBetTransaction } from './shared.js';

export function buildLimboTransaction(
	options: WithConfig<WithPartner<LimboTransactionOptions>>,
): Transaction {
	const scale = options.scale ?? DEFAULT_LIMBO_MULTIPLIER_SCALE;
	const numerator = Math.round(options.targetMultiplier * scale);
	if (!Number.isSafeInteger(scale) || scale <= 0) {
		throw new RangeError('Limbo scale must be a positive safe integer.');
	}
	if (!Number.isSafeInteger(numerator) || numerator <= 0) {
		throw new RangeError(
			'Limbo target multiplier must be a finite number above 0 at the given scale.',
		);
	}

	return buildSharedStandardGameBetTransaction({
		options,
		play: playV2,
		playWithSession,
		packageId: options.config.packageIds.limbo,
		gameArgs: [BigInt(numerator), BigInt(scale)],
	});
}
