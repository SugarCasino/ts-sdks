// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod/v4';
import { COIN_SIDES } from '@sugarcasino/sdk/games';
import { POSITIVE_INTEGER_PATTERN } from '../../utils/index.js';
import { configInputSchema } from './config.js';
import {
	builderModeSchema,
	coinTypeSchema,
	CURRENCY_AMOUNT_DESCRIPTION,
	currencyAmountSchema,
	executionWalletFields,
	gasBudgetSchema,
	optionalOwnerSchema,
	requireTransactionFields,
	standardGameExecutionWalletSchema,
	suiObjectIdSchema,
} from './shared.js';

export const COINFLIP_REQUIRED_FIELDS = ['owner', 'stake', 'side'] as const;
export const KENO_REQUIRED_FIELDS = ['owner', 'stake', 'configId', 'picks'] as const;
export const LIMBO_REQUIRED_FIELDS = ['owner', 'stake', 'targetMultiplier'] as const;
export const CONFIG_ID_REQUIRED_FIELDS = ['owner', 'stake', 'configId'] as const;
export const RANGE_REQUIRED_FIELDS = ['owner', 'stake', 'leftPoint', 'rightPoint'] as const;

export const SOCCER_REQUIRED_FIELDS = [
	'owner',
	'stake',
	'configId',
	'countryId',
	'shotZoneId',
] as const;

export const PVP_COINFLIP_CREATE_REQUIRED_FIELDS = ['owner', 'stake', 'creatorSide'] as const;
export const PVP_COINFLIP_GAME_REQUIRED_FIELDS = ['owner', 'gameId'] as const;

const metadataSchema = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]));
const MOVE_U8_MAX = 255;
const moveU8Schema = z.number().int().min(0).max(MOVE_U8_MAX);

const commonBuildInputSchema = configInputSchema
	.extend({
		mode: builderModeSchema,
		owner: optionalOwnerSchema,
		coinType: coinTypeSchema,
		metadata: metadataSchema.optional().describe('Metadata values encoded by @sugarcasino/sdk.'),
		gasBudget: gasBudgetSchema,
		useGasCoin: z
			.boolean()
			.optional()
			.describe('Allow the SUI gas coin to be used for native SUI bet coins.'),
		...executionWalletFields,
	})
	.strict();

const cancelBuildInputSchema = commonBuildInputSchema.omit({
	metadata: true,
	useGasCoin: true,
	// The SDK does not record a partner on cancellations.
	partner: true,
});

const stakeBuildInputSchema = commonBuildInputSchema
	.extend({
		executionWallet: standardGameExecutionWalletSchema,
		stake: currencyAmountSchema
			.optional()
			.describe(`Logical wager. ${CURRENCY_AMOUNT_DESCRIPTION}`),
		cashStake: currencyAmountSchema
			.optional()
			.describe(`Optional withdrawn amount. ${CURRENCY_AMOUNT_DESCRIPTION}`),
		betCount: z
			.union([z.number().int().positive(), z.string().regex(POSITIVE_INTEGER_PATTERN)])
			.optional()
			.describe(
				'Number of rounds in one transaction: games, balls, shots or spins depending on the game. Defaults to 1. Checked against the live maximum that read_game_metadata returns (max_number_of_games, max_number_of_balls, max_number_of_shots or max_number_of_spins); coinflip has none.',
			),
	})
	.strict();

export const coinflipInputSchema = stakeBuildInputSchema
	.extend({
		side: z.enum(COIN_SIDES).optional().describe('Selected coinflip side.'),
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({ input, context, fields: COINFLIP_REQUIRED_FIELDS });
	});

export const kenoInputSchema = stakeBuildInputSchema
	.extend({
		configId: moveU8Schema.optional().describe('On-chain Keno config id.'),
		picks: z
			.array(moveU8Schema)
			.optional()
			.describe('Keno board positions selected by the player.'),
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({ input, context, fields: KENO_REQUIRED_FIELDS });
	});

export const limboInputSchema = stakeBuildInputSchema
	.extend({
		targetMultiplier: z
			.number()
			.positive()
			.optional()
			.describe(
				'Decimal target multiplier, for example 2.5, rounded to two decimals. Read the allowed range (min_target_multiplier, max_target_multiplier) with read_game_metadata.',
			),
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({ input, context, fields: LIMBO_REQUIRED_FIELDS });
	});

export const configIdInputSchema = stakeBuildInputSchema
	.extend({
		configId: moveU8Schema.optional().describe('On-chain game config id.'),
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({ input, context, fields: CONFIG_ID_REQUIRED_FIELDS });
	});

export const rangeInputSchema = stakeBuildInputSchema
	.extend({
		leftPoint: z
			.number()
			.optional()
			.describe(
				'Lower bound of the range, from 0 to 100 and below rightPoint, rounded to six decimals.',
			),
		rightPoint: z
			.number()
			.optional()
			.describe(
				'Upper bound of the range, from 0 to 100 and above leftPoint, rounded to six decimals. Read the allowed zone size (min_zone_size, max_zone_size) with read_game_metadata.',
			),
		outOfRange: z
			.boolean()
			.optional()
			.describe('Whether the bet targets outside the selected range.'),
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({
			input,
			context,
			fields: RANGE_REQUIRED_FIELDS,
		});
	});

export const soccerInputSchema = stakeBuildInputSchema
	.extend({
		configId: moveU8Schema.optional().describe('On-chain Soccer config id.'),
		countryId: z
			.number()
			.int()
			.min(0)
			.max(65_535)
			.optional()
			.describe('On-chain Soccer country id.'),
		shotZoneId: moveU8Schema.optional().describe('On-chain Soccer shot zone id.'),
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({
			input,
			context,
			fields: SOCCER_REQUIRED_FIELDS,
		});
	});

export const pvpCoinflipCreateInputSchema = commonBuildInputSchema
	.extend({
		stake: currencyAmountSchema
			.optional()
			.describe(`Stake per player. ${CURRENCY_AMOUNT_DESCRIPTION}`),
		creatorSide: z.enum(COIN_SIDES).optional().describe('Creator side.'),
		isPrivate: z.boolean().optional().describe('Whether the PvP lobby is private.'),
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({ input, context, fields: PVP_COINFLIP_CREATE_REQUIRED_FIELDS });
	});

export const pvpCoinflipJoinInputSchema = commonBuildInputSchema
	.extend({
		maxStake: currencyAmountSchema
			.optional()
			.describe('Maximum stake in the selected currency. Required for session execution.'),
		gameId: suiObjectIdSchema.optional().describe('PvP Coinflip game object id.'),
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({ input, context, fields: PVP_COINFLIP_GAME_REQUIRED_FIELDS });
	});

export const pvpCoinflipCancelInputSchema = cancelBuildInputSchema
	.extend({
		gameId: suiObjectIdSchema.optional().describe('PvP Coinflip game object id.'),
	})
	.strict()
	.superRefine((input, context) => {
		requireTransactionFields({ input, context, fields: PVP_COINFLIP_GAME_REQUIRED_FIELDS });
	});

export type CoinflipInput = z.input<typeof coinflipInputSchema>;
export type KenoInput = z.input<typeof kenoInputSchema>;
export type LimboInput = z.input<typeof limboInputSchema>;
export type ConfigIdInput = z.input<typeof configIdInputSchema>;
export type RangeInput = z.input<typeof rangeInputSchema>;
export type SoccerInput = z.input<typeof soccerInputSchema>;
export type PvpCoinflipCreateInput = z.input<typeof pvpCoinflipCreateInputSchema>;
export type PvpCoinflipJoinInput = z.input<typeof pvpCoinflipJoinInputSchema>;
export type PvpCoinflipCancelInput = z.input<typeof pvpCoinflipCancelInputSchema>;

export type TransactionToolInput =
	| CoinflipInput
	| KenoInput
	| LimboInput
	| ConfigIdInput
	| RangeInput
	| SoccerInput
	| PvpCoinflipCreateInput
	| PvpCoinflipJoinInput
	| PvpCoinflipCancelInput;

export type StandardTransactionToolInput =
	| CoinflipInput
	| KenoInput
	| LimboInput
	| ConfigIdInput
	| RangeInput
	| SoccerInput;
