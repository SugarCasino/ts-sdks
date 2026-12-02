// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod/v4';
import { readInputSchema } from './config.js';
import {
	ADDRESS_DESCRIPTION,
	BUILDER_MODES,
	COIN_TYPE_DESCRIPTION,
	CURRENCY_AMOUNT_DESCRIPTION,
	currencyAmountSchema,
	executionWalletFields,
	requireTransactionFields,
	suiObjectIdSchema,
} from './shared.js';

export const SWEETHOUSE_AMOUNT_REQUIRED_FIELDS = ['owner', 'amount'] as const;
export const SWEETHOUSE_CLAIM_REQUIRED_FIELDS = ['owner', 'requestId'] as const;

const sweethouseBuildInputSchema = readInputSchema
	.extend({
		mode: z
			.enum(BUILDER_MODES)
			.default('build')
			.describe('Build, dry-run, or return a read-only plan.'),
		owner: z.string().min(1).optional().describe(ADDRESS_DESCRIPTION),
		coinType: z.string().min(1).optional().describe(COIN_TYPE_DESCRIPTION),
		gasBudget: z.number().int().positive().optional().describe('Optional gas budget in MIST.'),
		...executionWalletFields,
	})
	.strict();

export const buildSweetHouseDepositTransactionInputSchema = sweethouseBuildInputSchema
	.extend({
		amount: currencyAmountSchema
			.optional()
			.describe(`Deposit amount. ${CURRENCY_AMOUNT_DESCRIPTION}`),
		useGasCoin: z
			.boolean()
			.optional()
			.describe('Allow the SUI gas coin to be used for native SUI deposits.'),
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({ input, context, fields: SWEETHOUSE_AMOUNT_REQUIRED_FIELDS });
	});

export const buildSweetHouseRedeemRequestTransactionInputSchema = sweethouseBuildInputSchema
	.extend({
		amount: currencyAmountSchema
			.optional()
			.describe(
				`Staked coin amount for the selected SweetHouse pool. ${CURRENCY_AMOUNT_DESCRIPTION}`,
			),
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({ input, context, fields: SWEETHOUSE_AMOUNT_REQUIRED_FIELDS });
	});

export const buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInputSchema =
	sweethouseBuildInputSchema
		.extend({
			requestId: suiObjectIdSchema.optional().describe('SweetHouse redeem request id.'),
		})
		.strict()
		.superRefine((input, context) => {
			requireTransactionFields({ input, context, fields: SWEETHOUSE_CLAIM_REQUIRED_FIELDS });
		});

export type BuildSweetHouseDepositTransactionInput = z.input<
	typeof buildSweetHouseDepositTransactionInputSchema
>;
export type BuildSweetHouseRedeemRequestTransactionInput = z.input<
	typeof buildSweetHouseRedeemRequestTransactionInputSchema
>;
export type BuildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInput = z.input<
	typeof buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInputSchema
>;
