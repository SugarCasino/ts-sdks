// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import {
	buildReferralCommissionClaimTransactionInputSchema,
	buildReferralLevelUpUsdRewardsClaimTransactionInputSchema,
	getReferralCommissionInputSchema,
	getReferralLevelUpUsdRewardsInputSchema,
} from '../../../src/tools/schemas/referral.js';

describe('referral input schemas', () => {
	it('requires a referrer owner for claim reads and permits read-only claim planning', () => {
		expect(() => getReferralCommissionInputSchema.parse({})).toThrow(/expected string/u);
		expect(
			buildReferralCommissionClaimTransactionInputSchema.parse({
				mode: 'read-only',
			}),
		).toMatchObject({ mode: 'read-only' });
	});

	it.each([
		['commission reads', getReferralCommissionInputSchema],
		['level-up reward reads', getReferralLevelUpUsdRewardsInputSchema],
		['commission claims', buildReferralCommissionClaimTransactionInputSchema],
		['level-up reward claims', buildReferralLevelUpUsdRewardsClaimTransactionInputSchema],
	] as const)('rejects the unused partner input for %s', (_name, schema) => {
		expect(schema.safeParse({ partner: `0x${'1'.repeat(64)}` }).error?.issues).toContainEqual(
			expect.objectContaining({ code: 'unrecognized_keys', keys: ['partner'] }),
		);
	});
});
