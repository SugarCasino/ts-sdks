// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod/v4';
import { readInputSchema } from './config.js';
import {
	ADDRESS_DESCRIPTION,
	builderModeSchema,
	coinTypeSchema,
	gasBudgetSchema,
	optionalOwnerSchema,
	requireTransactionFields,
} from './shared.js';

export const REFERRAL_CLAIM_REQUIRED_FIELDS = ['owner'] as const;

const referralClaimInputSchema = readInputSchema
	.extend({
		mode: builderModeSchema,
		owner: optionalOwnerSchema,
		gasBudget: gasBudgetSchema,
	})
	.strict();

export const getReferralCommissionInputSchema = readInputSchema
	.extend({
		owner: z.string().min(1).describe(ADDRESS_DESCRIPTION),
		coinType: coinTypeSchema,
	})
	.strict();

export const getReferralLevelUpUsdRewardsInputSchema = readInputSchema
	.extend({
		owner: z.string().min(1).describe(ADDRESS_DESCRIPTION),
	})
	.strict();

export const buildReferralCommissionClaimTransactionInputSchema = referralClaimInputSchema
	.extend({
		coinType: coinTypeSchema,
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({ input, context, fields: REFERRAL_CLAIM_REQUIRED_FIELDS });
	});

export const buildReferralLevelUpUsdRewardsClaimTransactionInputSchema = referralClaimInputSchema
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({ input, context, fields: REFERRAL_CLAIM_REQUIRED_FIELDS });
	});

export type GetReferralCommissionInput = z.input<typeof getReferralCommissionInputSchema>;

export type GetReferralLevelUpUsdRewardsInput = z.input<
	typeof getReferralLevelUpUsdRewardsInputSchema
>;

export type BuildReferralCommissionClaimTransactionInput = z.input<
	typeof buildReferralCommissionClaimTransactionInputSchema
>;

export type BuildReferralLevelUpUsdRewardsClaimTransactionInput = z.input<
	typeof buildReferralLevelUpUsdRewardsClaimTransactionInputSchema
>;
