// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { playV2, playWithSession } from '../contracts/soccer/soccer.js';
import type { SoccerTransactionOptions, WithConfig, WithPartner } from '../types/index.js';
import { toU16, toU8 } from '../utils/numeric.js';
import { buildSharedStandardGameBetTransaction } from './shared.js';

export function buildSoccerTransaction(
	options: WithConfig<WithPartner<SoccerTransactionOptions>>,
): Transaction {
	const configId = toU8(options.configId);
	const countryId = toU16(options.countryId);
	const shotZoneId = toU8(options.shotZoneId);

	return buildSharedStandardGameBetTransaction({
		options,
		play: playV2,
		playWithSession,
		packageId: options.config.packageIds.soccer,
		gameArgs: [configId, countryId, shotZoneId],
	});
}
