import { normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import type { OpenedPlaySession, PlaySessionBetOptions } from '@sugarcasino/sdk/games';
import { createPersistentForms } from '@/hooks/use-persistent-forms';

/**
 * Demo key store: the session secret key is kept unencrypted in this browser's localStorage. A real
 * app should keep it in memory or a non-extractable key store and end the session at logout.
 */
export type StoredPlaySession = {
	key: { address: string; secretKey: string } | null;
	/** The session opened for `key`, as `getOpenedPlaySession` returned it. */
	opened: (OpenedPlaySession & { owner: string; digest: string }) | null;
};

export const usePlaySessionStore = createPersistentForms<StoredPlaySession>(
	'sugar-playground:play-session',
	{ key: null, opened: null },
);

/** The session options for a bet of `owner` in `coinType`, or null without a matching live session. */
export function findSessionBet(
	stored: StoredPlaySession,
	owner: string | undefined,
	coinType: string,
): { session: PlaySessionBetOptions; secretKey: string } | null {
	const { key, opened } = stored;
	if (
		key == null ||
		opened == null ||
		owner == null ||
		normalizeSuiAddress(opened.owner) !== normalizeSuiAddress(owner)
	) {
		return null;
	}
	const allowance = opened.allowances.find(
		(candidate) => normalizeStructTag(candidate.coinType) === normalizeStructTag(coinType),
	);
	return allowance == null
		? null
		: {
				session: {
					address: key.address,
					termsId: opened.termsId,
					allowanceId: allowance.allowanceId,
				},
				secretKey: key.secretKey,
			};
}

/** The store without one revoked allowance, forgetting the session once none is left. */
export function withoutAllowance(
	stored: StoredPlaySession,
	allowanceId: string,
): StoredPlaySession {
	const allowances = stored.opened?.allowances.filter(
		(allowance) => normalizeSuiAddress(allowance.allowanceId) !== normalizeSuiAddress(allowanceId),
	);
	return {
		...stored,
		opened:
			stored.opened == null || allowances == null || allowances.length === 0
				? null
				: { ...stored.opened, allowances },
	};
}
