// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod/v4';
import { BASE_UNIT_AMOUNT_PATTERN } from '../../utils/amount.js';
import { readInputSchema } from './config.js';
import {
	ADDRESS_DESCRIPTION,
	BUILDER_MODES,
	requireTransactionFields,
	suiObjectIdSchema,
} from './shared.js';

export const NFT_MINT_REQUIRED_FIELDS = ['owner', 'specId'] as const;

export const buildNftV1MintTransactionInputSchema = readInputSchema
	.extend({
		mode: z
			.enum(BUILDER_MODES)
			.default('build')
			.describe('Build, dry-run, or return a read-only plan.'),
		owner: z.string().min(1).optional().describe(ADDRESS_DESCRIPTION),
		specId: suiObjectIdSchema.optional().describe('NFT V1 specification id.'),
		maxPrice: z
			.string()
			.regex(BASE_UNIT_AMOUNT_PATTERN)
			.optional()
			.describe('Maximum NFT price in MIST as a nonnegative integer string.'),
		gasBudget: z.number().int().positive().optional().describe('Optional gas budget in MIST.'),
		useGasCoin: z
			.boolean()
			.optional()
			.describe('Allow the SUI gas coin to be used for the NFT payment.'),
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({ input, context, fields: NFT_MINT_REQUIRED_FIELDS });
	});

export type BuildNftV1MintTransactionInput = z.input<typeof buildNftV1MintTransactionInputSchema>;
