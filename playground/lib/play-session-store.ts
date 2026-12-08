import { normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import type { OpenedPlaySession, PlaySessionBetOptions } from '@sugarcasino/sdk/games';
import { createPersistentForms } from '@/hooks/use-persistent-forms';

/**
 * The session in this browser. Its key is a non-extractable WebCrypto key in IndexedDB (see
 * `session-key-store.ts`): only its address is kept here.
 */
export type StoredPlaySession = {
	key: { address: string } | null;
	/** The session opened for `key`, as `getOpenedPlaySession` returned it. */
	opened:
		| (OpenedPlaySession & { owner: string; digest: string; expiresAtMs: number | null })
		| null;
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
): { session: PlaySessionBetOptions } | null {
	const { key, opened } = stored;
	if (
		key == null ||
		opened == null ||
		owner == null ||
		normalizeSuiAddress(opened.owner) !== normalizeSuiAddress(owner)
	) {
		return null;
	}
	const hasAllowance = opened.allowances.some(
		(candidate) => normalizeStructTag(candidate.coinType) === normalizeStructTag(coinType),
	);
	return hasAllowance
		? {
				session: { address: key.address, termsId: opened.termsId, allowances: opened.allowances },
			}
		: null;
}
