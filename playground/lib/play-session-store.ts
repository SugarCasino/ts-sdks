import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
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
	opened:
		| (OpenedPlaySession & { owner: string; digest: string; expiresAtMs: number | null })
		| null;
};

export const usePlaySessionStore = createPersistentForms<StoredPlaySession>(
	'sugar-playground:play-session',
	{ key: null, opened: null },
);

/** A fresh session key, in the form the store keeps it. */
export function newSessionKey(): NonNullable<StoredPlaySession['key']> {
	const keypair = Ed25519Keypair.generate();
	return { address: keypair.toSuiAddress(), secretKey: keypair.getSecretKey() };
}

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
	const hasAllowance = opened.allowances.some(
		(candidate) => normalizeStructTag(candidate.coinType) === normalizeStructTag(coinType),
	);
	return hasAllowance
		? {
				session: { address: key.address, termsId: opened.termsId, allowances: opened.allowances },
				secretKey: key.secretKey,
			}
		: null;
}
