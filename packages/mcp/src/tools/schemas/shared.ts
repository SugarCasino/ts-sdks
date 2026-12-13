// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { isValidSuiObjectId } from '@mysten/sui/utils';
import { z } from 'zod/v4';
import { CURRENCY_AMOUNT_PATTERN } from '../../utils/index.js';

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
		'build returns unsigned transaction bytes, dry-run simulates the transaction, read-only returns a plan of the inputs, and execute submits it: through browser approval by the paired wallet, or with the local session wallet when executionWallet is session. Execute rejects config and providerUrl overrides.',
	);

export const optionalOwnerSchema = z
	.string()
	.min(1)
	.optional()
	.describe(
		`${ADDRESS_DESCRIPTION} Required unless mode is read-only, mode is execute with executionWallet session, or executionWallet is play-session, which always bets for the paired wallet.`,
	);

export const coinTypeSchema = z.string().min(1).optional().describe(COIN_TYPE_DESCRIPTION);

export const gasBudgetSchema = z
	.number()
	.int()
	.positive()
	.optional()
	.describe('Optional gas budget in MIST.');

/** Each tool describes the session wallet id for its own use. */
export const sessionWalletIdBaseSchema = z.uuid().optional();

export const executionWalletFields = {
	executionWallet: z
		.enum(['connected', 'session'])
		.default('connected')
		.describe(
			'For execute mode, use connected for browser approval or session to sign and submit with the local session wallet. Session execution requires an explicit network.',
		),
	sessionWalletId: sessionWalletIdBaseSchema.describe(
		'Named local session wallet used when executionWallet is session.',
	),
};

/** Standard games can also be signed by the play session key, which stakes from the paired wallet. */
export const standardGameExecutionWalletSchema = z
	.enum(['connected', 'session', 'play-session'])
	.default('connected')
	.describe(
		'For execute mode, use connected for browser approval, or session to sign and submit with the local session wallet. play-session signs with the local play session key: the stake comes from the paired wallet within the limits it approved with open_play_session, and the payout returns to it. It applies in build and dry-run too, ignores partner and useGasCoin, and refuses gasBudget. Session and play-session execution require an explicit network.',
	);

export const suiObjectIdSchema = z
	.string()
	.min(1)
	.refine(isValidSuiObjectId, { message: 'Expected a valid Sui object id.' });

export function requireTransactionFields({
	input,
	context,
	fields,
}: {
	input: { mode?: string | undefined; executionWallet?: string | undefined } & Record<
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
	const signsLocally =
		input.mode === 'execute' && (playSession || input.executionWallet === 'session');
	for (const field of fields) {
		if (field === 'owner' && (playSession || signsLocally)) {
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

	// A local key signs without approval, so it never falls back to a network saved by an earlier login.
	if (signsLocally && input['network'] == null) {
		context.addIssue({
			code: 'custom',
			path: ['network'],
			message: `network is required when mode is "execute" and executionWallet is "${input.executionWallet}".`,
		});
	}
}
