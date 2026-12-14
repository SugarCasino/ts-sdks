import type { SugarClient } from '@sugarcasino/sdk';

const LOOKUP_TIMEOUT_MS = 5_000;

/**
 * The candidate that has opened a play session, live, paused or expired, so that an existing
 * passkey connects with one prompt. Only the owner's signature creates an `AllowanceCap` and it
 * cannot be transferred, so nobody can make a wrong candidate match. Returns null when no session
 * is found or the chain cannot be read: the wallet then asks for the passkey a second time.
 */
export async function findSessionOwner({
	client,
	candidates,
}: {
	client: { sugar: SugarClient };
	candidates: ReadonlyArray<string>;
}): Promise<string | null> {
	const signal = AbortSignal.timeout(LOOKUP_TIMEOUT_MS);
	const allowances = await Promise.all(
		candidates.map(async (owner) =>
			client.sugar.getPlaySessionAllowances({ owner, signal }).catch(() => []),
		),
	);
	return candidates.find((_, index) => (allowances[index] ?? []).length > 0) ?? null;
}
