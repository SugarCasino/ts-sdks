// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod/v4';
import { configInputSchema } from './config.js';
import {
	coinTypeSchema,
	CURRENCY_AMOUNT_DESCRIPTION,
	currencyAmountSchema,
	gasBudgetSchema,
} from './shared.js';

export type OpenPlaySessionInput = z.input<typeof openPlaySessionInputSchema>;
export type PlaySessionControlInput = z.input<typeof playSessionControlInputSchema>;
export type ClosePlaySessionInput = z.input<typeof closePlaySessionInputSchema>;

const PLAY_SESSION_MODES = ['build', 'dry-run', 'execute'] as const;

/** 30 days, like the SDK. */
export const DEFAULT_PLAY_SESSION_HOURS = 720;
/** 90 days: play_session refuses a later expiry. */
const MAX_PLAY_SESSION_HOURS = 2160;
/** SUI the opening sends to the session key for gas when `gasFloat` is omitted. */
export const DEFAULT_PLAY_SESSION_GAS_FLOAT = '0.1';
/** Most SUI an opening sends to the session key: whoever holds the key can spend it freely. */
export const MAX_PLAY_SESSION_GAS_FLOAT = '1';

export const openPlaySessionInputSchema = configInputSchema
	.extend({
		mode: z
			.enum(PLAY_SESSION_MODES)
			.default('build')
			.describe(
				'build returns the unsigned opening, dry-run simulates it, and execute opens browser approval so the paired wallet signs it. Every mode rejects config and providerUrl overrides.',
			),
		coins: z
			.array(
				z
					.object({
						coinType: coinTypeSchema,
						stakeLimit: currencyAmountSchema.describe(
							`Most the session may stake in this coin over its life, above 0. ${CURRENCY_AMOUNT_DESCRIPTION}`,
						),
					})
					.strict(),
			)
			.min(1)
			.describe('One entry per coin the session may stake, each coin type once.'),
		durationHours: z
			.number()
			.positive()
			.max(MAX_PLAY_SESSION_HOURS)
			.default(DEFAULT_PLAY_SESSION_HOURS)
			.describe(
				'Hours until the session expires, at most 2160 (90 days). Defaults to 720 (30 days).',
			),
		gasFloat: currencyAmountSchema
			.default(DEFAULT_PLAY_SESSION_GAS_FLOAT)
			.describe(
				'SUI the paired wallet sends to the session key so it can pay gas, at most 1. Defaults to 0.1. end_play_session sends back what is left.',
			),
		gasBudget: gasBudgetSchema,
	})
	.strict();

/** Owner-signed control of the existing session: pause, resume or close. */
export const playSessionControlInputSchema = configInputSchema
	.omit({ partner: true })
	.extend({
		mode: z
			.enum(PLAY_SESSION_MODES)
			.default('build')
			.describe(
				'build returns the unsigned transaction, dry-run simulates it, and execute opens browser approval so the paired wallet signs it. Execute rejects config and providerUrl overrides.',
			),
		gasBudget: gasBudgetSchema,
	})
	.strict();

/** Closing also reaches sessions whose key is on another device or lost. */
export const closePlaySessionInputSchema = playSessionControlInputSchema.extend({
	openingDigest: z
		.string()
		.min(1)
		.optional()
		.describe(
			'Closes this session instead of the one of this device: an openingDigest of otherSessions from get_play_session.',
		),
});
