// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Keypair } from '@mysten/sui/cryptography';
import { normalizeSuiAddress } from '@mysten/sui/utils';
import type {
	FoundPlaySession,
	PlaySessionAllowance,
	PlaySessionAllowanceStatus,
} from '@sugarcasino/sdk/games';
import { resolveOwnerAddress, type SugarClientBundle } from '../runtime/client.js';
import { TOOL_NAMES } from '../tools/names.js';
import { loadCredentials } from './credentials.js';
import { loadPlaySessionSigners } from './play-session-keys.js';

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

/** Whether the session key at `address` holds the allowance, or held it before a pause. */
export function isAllowanceOf({
	allowance: { spender, name },
	address,
}: {
	allowance: Pick<PlaySessionAllowance, 'spender' | 'name'>;
	address: string;
}): boolean {
	return spender === address || name.startsWith(address.slice(2));
}

/** One status for a session: one coin it can still stake keeps it active. */
export function playSessionStatus(
	allowances: ReadonlyArray<Pick<PlaySessionAllowance, 'status'>>,
): PlaySessionAllowanceStatus {
	return (
		(['active', 'paused', 'limit-reached'] as const).find((status) =>
			allowances.some((allowance) => allowance.status === status),
		) ?? 'expired'
	);
}

/**
 * The session of a local key, live ones first, or null. `allowances` holds every play session
 * allowance of the owner, other devices' included.
 */
export async function findLocalPlaySession({
	owner,
	bundle,
}: {
	owner: string;
	bundle: SugarClientBundle;
}): Promise<{
	allowances: Array<PlaySessionAllowance>;
	local: { signer: Keypair; session: FoundPlaySession } | null;
}> {
	const [signers, allowances] = await Promise.all([
		loadPlaySessionSigners({ network: bundle.config.network, owner }),
		bundle.client.sugar.getPlaySessionAllowances({ owner }),
	]);
	const candidates = signers.flatMap((signer) => {
		const own = allowances.filter((item) =>
			isAllowanceOf({ allowance: item, address: signer.toSuiAddress() }),
		);
		return own.length === 0 ? [] : [{ signer, status: playSessionStatus(own) }];
	});
	const signer = (
		candidates.find(({ status }) => status === 'active') ??
		candidates.find(({ status }) => status === 'paused') ??
		candidates[0]
	)?.signer;
	const session =
		signer && (await bundle.client.sugar.getPlaySession({ owner, session: signer.toSuiAddress() }));
	return { allowances, local: signer && session ? { signer, session } : null };
}

/** What a bet signed by the local play session key needs: its live session of `owner`. */
export async function resolvePlaySessionBet({
	owner,
	bundle,
}: {
	owner: string;
	bundle: SugarClientBundle;
}): Promise<PlaySessionBet> {
	const { local } = await findLocalPlaySession({ owner, bundle });
	if (local == null) {
		throw new Error(
			`No play session is open for the paired wallet. Call "${TOOL_NAMES.openPlaySession}" and approve it in the browser first.`,
		);
	}
	const { signer, session } = local;
	const status = playSessionStatus(session.allowances);
	if (status === 'expired' || status === 'limit-reached') {
		throw new Error(
			`The play session ${status === 'expired' ? 'has expired' : 'has used up its stake limits'}. Call "${TOOL_NAMES.openPlaySession}" to open a new one.`,
		);
	}
	if (status === 'paused') {
		throw new Error(
			`The play session is paused. Call "${TOOL_NAMES.resumePlaySession}" and approve it in the browser first.`,
		);
	}
	return {
		address: signer.toSuiAddress(),
		termsId: session.termsId,
		allowances: session.allowances,
	};
}
