import { type ExportedWebCryptoKeypair, WebCryptoSigner } from '@mysten/webcrypto-signer';
import { createStore, del, get, getMany, keys, set } from 'idb-keyval';
import type { SugarClient } from '@sugarcasino/sdk';

const KEY_STORE = createStore('sugar-playground:session-keys', 'keys');
const ACTIVITY_STORE = createStore('sugar-playground:session-activity', 'last-active');

/** A key idle this long needs the wallet again: a reload never re-arms it (audit M4). */
export const SESSION_IDLE_MS = 24 * 60 * 60 * 1000;

/**
 * Creates a session key that cannot be exported: its private key is a non-extractable WebCrypto
 * key, kept in this browser's IndexedDB under the session address.
 */
export async function createSessionKey(): Promise<string> {
	const signer = await WebCryptoSigner.generate({ extractable: false });
	const address = signer.toSuiAddress();
	await set(address, signer.export(), KEY_STORE);
	await set(address, Date.now(), ACTIVITY_STORE);
	return address;
}

/** The signer of the session key at `address`, if this browser still holds it. */
export async function loadSessionSigner(address: string): Promise<WebCryptoSigner> {
	const exported = await get<ExportedWebCryptoKeypair>(address, KEY_STORE);
	if (exported == null) {
		throw new Error('This browser no longer holds the session key.');
	}
	await set(address, Date.now(), ACTIVITY_STORE);
	return WebCryptoSigner.import(exported);
}

export async function deleteSessionKey(address: string): Promise<void> {
	await del(address, KEY_STORE);
	await del(address, ACTIVITY_STORE);
}

/**
 * Deletes the session key at `address` only once the chain shows no live session of `owner` for it,
 * so that a failed or unknown opening never loses the key of a live allowance. A read error keeps
 * the key.
 */
export async function deleteEndedSessionKey({
	client,
	owner,
	address,
}: {
	client: { sugar: SugarClient };
	owner: string;
	address: string;
}): Promise<void> {
	if ((await client.sugar.getPlaySession({ owner, session: address })) == null) {
		await deleteSessionKey(address);
	}
}

/**
 * Addresses of the session keys this browser holds and used within `SESSION_IDLE_MS`. An idle key
 * stays stored, so its allowance can still be ended, but a reload no longer re-arms it.
 */
export async function listSessionKeys(now: number = Date.now()): Promise<Array<string>> {
	const addresses = await keys<string>(KEY_STORE);
	const lastActive = await getMany<number | undefined>(addresses, ACTIVITY_STORE);
	return addresses.filter((_, index) => {
		const at = lastActive[index];
		return at !== undefined && now - at < SESSION_IDLE_MS;
	});
}
