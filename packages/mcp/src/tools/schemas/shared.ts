// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { isValidSuiObjectId } from '@mysten/sui/utils';
import { z } from 'zod/v4';
import type { BuilderMode } from '../../runtime/types.js';
import { CURRENCY_AMOUNT_PATTERN } from '../../utils/index.js';

export type ExecutionWallet = z.infer<typeof standardGameExecutionWalletSchema>;

export const BUILDER_MODES = ['build', 'dry-run', 'read-only', 'execute'] as const;

export const ADDRESS_DESCRIPTION: string =
	'Sui address or SuiNS name such as 0xabc..., name.sui, or sub.name.sui.';

const COIN_TYPE_DESCRIPTION =
	'Move coin type such as 0x2::sui::SUI. Defaults to the SDK-configured SUI coin type.';

export const CURRENCY_AMOUNT_DESCRIPTION: string =
	'Currency amount in the chosen coin, converted to base units using the configured coin decimals.';

export const currencyAmountSchema = z.union([
	z.number().nonnegative(),
	z.string().regex(CURRENCY_AMOUNT_PATTERN),
]);

export const builderModeSchema = z
	.enum(BUILDER_MODES)
	.default('build')
	.describe(
		'build returns unsigned transaction bytes, dry-run simulates the transaction, read-only returns a plan of the inputs, and execute submits it: through browser approval by the paired wallet, or with the local play session key when executionWallet is play-session. Execute rejects config and providerUrl overrides.',
	);

export const optionalOwnerSchema = z
	.string()
	.min(1)
	.optional()
	.describe(
		`${ADDRESS_DESCRIPTION} Required unless mode is read-only or executionWallet is play-session, which always bets for the paired wallet.`,
	);

export const coinTypeSchema = z.string().min(1).optional().describe(COIN_TYPE_DESCRIPTION);

export const gasBudgetSchema = z
	.number()
	.int()
	.positive()
	.optional()
	.describe('Optional gas budget in MIST.');

/** Standard games can also be signed by the play session key, which stakes from the paired wallet. */
export const standardGameExecutionWalletSchema = z
	.enum(['connected', 'play-session'])
	.default('connected')
	.describe(
		'For execute mode, connected asks the paired wallet for browser approval and play-session signs with the local play session key: the stake comes from the paired wallet within the limits it approved with open_play_session, and the payout returns to it. It applies in build and dry-run too, and refuses partner, useGasCoin and gasBudget. Play session execution requires an explicit network.',
	);

export const suiObjectIdSchema = z
	.string()
	.min(1)
	.refine(isValidSuiObjectId, { error: 'Expected a valid Sui object id.' });

export function requireTransactionFields({
	input,
	context,
	fields,
}: {
	input: { mode?: BuilderMode | undefined; executionWallet?: ExecutionWallet | undefined } & Record<
		string,
		unknown
	>;
	context: z.RefinementCtx;
	fields: ReadonlyArray<string>;
}): void {
	if (input.mode === 'read-only') {
		return;
	}

	const playSession = input.executionWallet === 'play-session';
	for (const field of fields) {
		if (field === 'owner' && playSession) {
			continue;
		}

		const value = input[field];
		if (value == null || value === '') {
			context.addIssue({
				code: 'custom',
				path: [field],
				message: `${field} is required unless mode is "read-only".`,
			});
		}
	}

	// No one approves a session bet, and a low budget would let losses land while wins run out of gas.
	if (playSession && input['gasBudget'] != null) {
		context.addIssue({
			code: 'custom',
			path: ['gasBudget'],
			message: 'gasBudget cannot be set when executionWallet is "play-session".',
		});
	}

	if (playSession && input['partner'] != null) {
		context.addIssue({
			code: 'custom',
			path: ['partner'],
			message:
				'partner cannot be set when executionWallet is "play-session": the session uses the partner recorded by open_play_session.',
		});
	}

	if (playSession && input['useGasCoin'] != null) {
		context.addIssue({
			code: 'custom',
			path: ['useGasCoin'],
			message:
				'useGasCoin cannot be set when executionWallet is "play-session": the stake comes from the paired wallet.',
		});
	}

	// The play session key signs without approval, so it never falls back to a network saved by an earlier login.
	if (playSession && input.mode === 'execute' && input['network'] == null) {
		context.addIssue({
			code: 'custom',
			path: ['network'],
			message: 'network is required when mode is "execute" and executionWallet is "play-session".',
		});
	}
}
