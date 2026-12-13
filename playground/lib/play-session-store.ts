import { normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import * as React from 'react';
import { create } from 'zustand';
import type { SugarClient } from '@sugarcasino/sdk';
import type { FoundPlaySession, PlaySessionBetOptions } from '@sugarcasino/sdk/games';
import { getErrorMessage } from '@/components/integration-shell/helpers/errors';
import { listSessionKeys } from '@/lib/session-key-store';

/**
 * A live or paused session of `owner`. Nothing about it is stored: its key is a non-extractable
 * WebCrypto key in IndexedDB (see `session-key-store.ts`) and the rest is read from the chain.
 */
export type LivePlaySession = FoundPlaySession & { owner: string; address: string };

type SessionClient = { sugar: SugarClient };

type PlaySessionState = {
	/** The client and owner the session was looked up for, `null` before the first lookup. */
	lookup: { client: SessionClient; owner: string } | null;
	session: LivePlaySession | null;
	/** Why the last lookup failed: the session may still be live. */
	error: string | null;
	setSession: (
		client: SessionClient,
		owner: string,
		found: { session: LivePlaySession | null; error?: string },
	) => void;
};

const usePlaySessionState = create<PlaySessionState>()((set) => ({
	lookup: null,
	session: null,
	error: null,
	setSession: (client, owner, { session, error = null }) => {
		set({ lookup: { client, owner: normalizeSuiAddress(owner) }, session, error });
	},
}));

/** The first session key of this browser with a live or paused session of `owner`. */
async function findLiveSession({
	client,
	owner,
}: {
	client: SessionClient;
	owner: string;
}): Promise<LivePlaySession | null> {
	for (const address of await listSessionKeys()) {
		// oxlint-disable-next-line no-await-in-loop -- A browser holds one key per wallet at most.
		const found = await client.sugar.getPlaySession({ owner, session: address });
		if (found != null) {
			return { ...found, owner, address };
		}
	}
	return null;
}

/**
 * The live or paused session of `owner` in this browser, found again from its keys and the chain
 * after a reload. `isLoading` is true until the lookup for this client and owner ends.
 */
export function usePlaySession({
	client,
	owner,
}: {
	client: SessionClient;
	owner: string | undefined;
}) {
	const lookup = usePlaySessionState((state) => state.lookup);
	const session = usePlaySessionState((state) => state.session);
	const error = usePlaySessionState((state) => state.error);
	const setState = usePlaySessionState((state) => state.setSession);
	const normalizedOwner = owner == null ? null : normalizeSuiAddress(owner);
	const isLoading =
		normalizedOwner != null && (lookup?.client !== client || lookup.owner !== normalizedOwner);

	React.useEffect(() => {
		if (normalizedOwner == null || !isLoading) {
			return;
		}
		let cancelled = false;
		void findLiveSession({ client, owner: normalizedOwner })
			.then(
				(found) => ({ session: found }),
				(lookupError: unknown) => ({ session: null, error: getErrorMessage(lookupError) }),
			)
			.then((result) => {
				if (!cancelled) {
					setState(client, normalizedOwner, result);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [client, isLoading, normalizedOwner, setState]);

	const setSession = React.useCallback(
		(sessionOwner: string, next: LivePlaySession | null) => {
			setState(client, sessionOwner, { session: next });
		},
		[client, setState],
	);

	return {
		session: normalizedOwner == null || isLoading ? null : session,
		error: normalizedOwner == null || isLoading ? null : error,
		isLoading,
		setSession,
	};
}

/**
 * The session options for a bet in `coinType`, or null when the session has no running allowance
 * for it.
 */
export function findSessionBet({
	session,
	coinType,
}: {
	session: LivePlaySession | null;
	coinType: string;
}): { session: PlaySessionBetOptions } | null {
	const hasAllowance = session?.allowances.some(
		(candidate) =>
			candidate.status === 'active' &&
			normalizeStructTag(candidate.coinType) === normalizeStructTag(coinType),
	);
	return session != null && hasAllowance === true
		? {
				session: {
					address: session.address,
					termsId: session.termsId,
					allowances: session.allowances,
				},
			}
		: null;
}
