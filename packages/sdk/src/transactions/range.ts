// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { playV2 } from '../contracts/range/range.js';
import type { RangeTransactionOptions, WithConfig, WithPartner } from '../types/index.js';
import { DEFAULT_RANGE_SCALE } from '../utils/constants.js';
import { buildSharedStandardGameBetTransaction } from './shared.js';

export function buildRangeTransaction(
	options: WithConfig<WithPartner<RangeTransactionOptions>>,
): Transaction {
	const scale = options.scale ?? DEFAULT_RANGE_SCALE;
	const leftPoint = Math.round(options.leftPoint * scale);
	const rightPoint = Math.round(options.rightPoint * scale);

	return buildSharedStandardGameBetTransaction(options, playV2, options.config.packageIds.range, [
		BigInt(leftPoint),
		BigInt(rightPoint),
		Boolean(options.outOfRange),
	]);
}
