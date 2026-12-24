// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { playV2, playWithSession } from '../contracts/wheel/wheel.js';
import type { WheelTransactionOptions, WithConfig, WithPartner } from '../types/index.js';
import { toU8 } from '../utils/numeric.js';
import { buildSharedStandardGameBetTransaction } from './shared.js';

export function buildWheelTransaction(
	options: WithConfig<WithPartner<WheelTransactionOptions>>,
): Transaction {
	const configId = toU8(options.configId);

	return buildSharedStandardGameBetTransaction({
		options,
		play: playV2,
		playWithSession,
		packageId: options.config.packageIds.wheel,
		gameArgs: [configId],
	});
}
