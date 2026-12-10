import { type ExportedWebCryptoKeypair, WebCryptoSigner } from '@mysten/webcrypto-signer';
import { createStore, del, get, keys, set } from 'idb-keyval';
import type { SugarClient } from '@sugarcasino/sdk';

const KEY_STORE = createStore('sugar-playground:session-keys', 'keys');

/**
 * Creates a session key that cannot be exported: its private key is a non-extractable WebCrypto
 * key, kept in this browser's IndexedDB under the session address.
 */
export async function createSessionKey(): Promise<string> {
	const signer = await WebCryptoSigner.generate({ extractable: false });
	const address = signer.toSuiAddress();
	await set(address, signer.export(), KEY_STORE);
	return address;
}

/** The signer of the session key at `address`, if this browser still holds it. */
export async function loadSessionSigner(address: string): Promise<WebCryptoSigner> {
	const exported = await get<ExportedWebCryptoKeypair>(address, KEY_STORE);
	if (exported == null) {
		throw new Error('This browser no longer holds the session key.');
	}
	return WebCryptoSigner.import(exported);
}

export function deleteSessionKey(address: string): Promise<void> {
	return del(address, KEY_STORE);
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

/** Addresses of the session keys this browser holds. */
export function listSessionKeys(): Promise<Array<string>> {
	return keys<string>(KEY_STORE);
}
