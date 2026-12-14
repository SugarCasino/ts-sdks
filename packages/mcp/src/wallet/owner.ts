// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { resolveOwnerAddress, type SugarClientBundle } from '../runtime/client.js';
import { TOOL_NAMES } from '../tools/names.js';
import type { TransactionToolInput } from '../tools/schemas/index.js';
import { requireString } from '../utils/validation.js';
import { loadCredentials } from './credentials.js';
import { resolvePlaySessionOwner } from './play-session.js';
import { loadSessionSigner, loadSessionWallet } from './session-storage.js';

export async function resolveTransactionOwner({
	input,
	operation,
	bundle,
}: {
	operation: 'games' | 'SweetHouse transactions';
	input: Pick<TransactionToolInput, 'mode' | 'executionWallet' | 'owner' | 'sessionWalletId'>;
	bundle: SugarClientBundle;
}): Promise<string> {
	if (input.executionWallet === 'play-session') {
		return resolvePlaySessionOwner({ owner: input.owner, bundle });
	}
	if (input.mode !== 'execute' || input.executionWallet !== 'session') {
		return resolveOwnerAddress({
			owner: requireString({ value: input.owner, fieldName: 'owner' }),
			bundle,
		});
	}

	const sessionWallet = await loadSessionWallet(input.sessionWalletId);
	if (!sessionWallet) {
		throw new Error(
			`No session wallet exists. Call "${TOOL_NAMES.setupSessionWallet}" first, then fund its address before executing ${operation}.`,
		);
	}
	const sessionAddress = (await loadSessionSigner(input.sessionWalletId)).toSuiAddress();
	if (sessionWallet.address !== sessionAddress) {
		throw new Error(
			`The saved session wallet address does not match its keychain signer. Recover the intended wallet with "${TOOL_NAMES.setupSessionWallet}" before executing ${operation}.`,
		);
	}
	if (input.owner != null && input.owner !== '') {
		const requestedOwner = await resolveOwnerAddress({ owner: input.owner, bundle });
		if (requestedOwner !== sessionAddress) {
			throw new RangeError(
				'owner must match the local session wallet address when executionWallet is "session".',
			);
		}
	}
	return sessionAddress;
}

export async function resolveWalletOwner({
	input,
	bundle,
}: {
	input: {
		owner?: string | undefined;
		sessionWalletId?: string | undefined;
	};
	bundle: SugarClientBundle;
}): Promise<string> {
	if (input.owner != null && input.owner !== '') {
		return resolveOwnerAddress({ owner: input.owner, bundle });
	}
	if (input.sessionWalletId != null && input.sessionWalletId !== '') {
		const sessionWallet = await loadSessionWallet(input.sessionWalletId);
		if (!sessionWallet) {
			throw new Error('No local session wallet exists with that ID.');
		}
		return sessionWallet.address;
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
