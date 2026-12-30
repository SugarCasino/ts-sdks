// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { resolveOwnerAddress, type SugarClientBundle } from '../runtime/client.js';
import { TOOL_NAMES } from '../tools/names.js';
import type { ExecutionWallet } from '../tools/schemas/shared.js';
import { requireString } from '../utils/validation.js';
import { loadCredentials } from './credentials.js';
import { resolvePlaySessionOwner } from './play-session.js';

/** The sender a transaction is built for: the paired wallet in a play session, else `owner`. */
export async function resolveTransactionOwner({
	input,
	bundle,
}: {
	input: { owner?: string | undefined; executionWallet?: ExecutionWallet | undefined };
	bundle: SugarClientBundle;
}): Promise<string> {
	return input.executionWallet === 'play-session'
		? resolvePlaySessionOwner({ owner: input.owner, bundle })
		: resolveOwnerAddress({
				owner: requireString({ value: input.owner, fieldName: 'owner' }),
				bundle,
			});
}

export async function resolveWalletOwner({
	input,
	bundle,
}: {
	input: { owner?: string | undefined };
	bundle: SugarClientBundle;
}): Promise<string> {
	if (input.owner != null && input.owner !== '') {
		return resolveOwnerAddress({ owner: input.owner, bundle });
	}
	const credentials = await loadCredentials();
	const profile = credentials.profiles[bundle.config.network];
	if (!profile) {
		throw new Error(
			`No wallet is connected for ${bundle.config.network}. Call "${TOOL_NAMES.sugarLogin}" first.`,
		);
	}
	return profile.address;
}
