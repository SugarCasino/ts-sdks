// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { playV2, playWithSession } from '../contracts/range/range.js';
import type { RangeTransactionOptions, WithConfig, WithPartner } from '../types/index.js';
import { DEFAULT_RANGE_SCALE, RANGE_POINT_LIMIT } from '../utils/constants.js';
import { buildSharedStandardGameBetTransaction } from './shared.js';

export function buildRangeTransaction(
	options: WithConfig<WithPartner<RangeTransactionOptions>>,
): Transaction {
	const scale = options.scale ?? DEFAULT_RANGE_SCALE;
	const leftPoint = Math.round(options.leftPoint * scale);
	const rightPoint = Math.round(options.rightPoint * scale);
	// Matches the contract: left_point < right_point <= MAX_RANGE (RANGE_POINT_LIMIT).
	if (
		!Number.isSafeInteger(leftPoint) ||
		!Number.isSafeInteger(rightPoint) ||
		leftPoint < 0 ||
		leftPoint >= rightPoint ||
		rightPoint > RANGE_POINT_LIMIT
	) {
		throw new RangeError(
			`Range points must be finite and satisfy 0 <= leftPoint < rightPoint <= ${RANGE_POINT_LIMIT} after scaling.`,
		);
	}

	return buildSharedStandardGameBetTransaction({
		options,
		play: playV2,
		playWithSession,
		packageId: options.config.packageIds.range,
		gameArgs: [BigInt(leftPoint), BigInt(rightPoint), Boolean(options.outOfRange)],
	});
}
