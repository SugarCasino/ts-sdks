// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizeSuiAddress } from '@mysten/sui/utils';
import { resolveOwnerAddress, type SugarClientBundle } from '../runtime/client.js';
import { TOOL_NAMES } from '../tools/names.js';
import { loadCredentials } from './credentials.js';
import { loadPlaySessionSigner } from './session-storage.js';

type PlaySessionBet = NonNullable<
	Parameters<SugarClientBundle['client']['sugar']['tx']['createGameBet']>[0]['session']
>;

/** The paired wallet, the only owner the local play session key acts for. */
export async function resolvePlaySessionOwner({
	owner,
	bundle,
}: {
	/** When given, it must be the paired wallet. */
	owner?: string | undefined;
	bundle: SugarClientBundle;
}): Promise<string> {
	const { network } = bundle.config;
	const profile = (await loadCredentials()).profiles[network];
	if (!profile) {
		throw new Error(
			`No wallet is connected for ${network}. Call "${TOOL_NAMES.sugarLogin}" first.`,
		);
	}
	const paired = normalizeSuiAddress(profile.address);
	if (owner != null && owner !== '' && (await resolveOwnerAddress({ owner, bundle })) !== paired) {
		throw new RangeError('owner must match the paired wallet address in a play session.');
	}
	return paired;
}

/** What a bet signed by the local play session key needs: its live session of `owner`. */
export async function resolvePlaySessionBet({
	owner,
	bundle,
}: {
	owner: string;
	bundle: SugarClientBundle;
}): Promise<PlaySessionBet> {
	const address = (await loadPlaySessionSigner())?.toSuiAddress();
	const session =
		address == null ? null : await bundle.client.sugar.getPlaySession({ owner, session: address });
	if (address == null || session == null) {
		throw new Error(
			`No play session is open for the paired wallet. Call "${TOOL_NAMES.openPlaySession}" and approve it in the browser first.`,
		);
	}
	if ((session.expiresAtMs ?? Infinity) <= Date.now()) {
		throw new Error(
			`The play session has expired. Call "${TOOL_NAMES.openPlaySession}" to open a new one.`,
		);
	}
	if (session.allowances.every(({ status }) => status === 'paused')) {
		throw new Error(
			`The play session is paused. Call "${TOOL_NAMES.resumePlaySession}" and approve it in the browser first.`,
		);
	}
	return { address, termsId: session.termsId, allowances: session.allowances };
}
