// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { PasskeyProvider } from '@mysten/sui/keypairs/passkey';
import { randomBytes } from '@noble/hashes/utils.js';
import { PasskeyCancelledError } from './errors.js';

/** Relying party and prompt timeout of every passkey request. */
export type WebAuthnOptions = { rpId: string; rpName: string; timeoutMs: number };

type RegistrationCredential = Awaited<ReturnType<PasskeyProvider['create']>>;

type AuthenticationCredential = Awaited<ReturnType<PasskeyProvider['get']>>;

/**
 * WebAuthn calls of one relying party, for Mysten's `PasskeyKeypair`. Once the user picks a
 * passkey, later prompts of this provider ask for that passkey only, so the second prompt of a
 * recovery cannot switch to another one.
 */
export class WebAuthnProvider implements PasskeyProvider {
	readonly #options: WebAuthnOptions;
	readonly #label: string;
	#credentialId: Uint8Array<ArrayBuffer> | undefined;

	constructor({
		options,
		label = options.rpName,
		credentialId,
	}: {
		options: WebAuthnOptions;
		label?: string | undefined;
		credentialId?: Uint8Array<ArrayBuffer> | undefined;
	}) {
		this.#options = options;
		this.#label = label;
		this.#credentialId = credentialId;
	}

	/** The passkey the user created or picked. Throws before that. */
	get credentialId(): Uint8Array<ArrayBuffer> {
		if (this.#credentialId == null) {
			throw new Error('No passkey was created or picked yet.');
		}

		return this.#credentialId;
	}

	async create(): Promise<RegistrationCredential> {
		const { rpId, rpName, timeoutMs } = this.#options;
		const credential = await requestCredential<RegistrationCredential>({
			request: async () =>
				navigator.credentials.create({
					publicKey: {
						rp: { id: rpId, name: rpName },
						user: {
							id: randomBytes(16),
							name: this.#label,
							displayName: this.#label,
						},
						// No server verifies the attestation: the public key alone defines the wallet.
						challenge: randomChallenge(),
						// Sui passkey signatures are secp256r1 (ES256) only.
						pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
						authenticatorSelection: {
							residentKey: 'required',
							requireResidentKey: true,
							userVerification: 'required',
						},
						timeout: timeoutMs,
					},
				}),
			cancelledMessage: 'Passkey creation was cancelled. Try again to create your wallet.',
		});
		this.#credentialId = new Uint8Array(credential.rawId);
		return credential;
	}

	async get(
		challenge: Uint8Array,
		credentialId: Uint8Array | undefined = this.#credentialId,
	): Promise<AuthenticationCredential> {
		const { rpId, timeoutMs } = this.#options;
		const credential = await requestCredential<AuthenticationCredential>({
			request: async () =>
				navigator.credentials.get({
					publicKey: {
						rpId,
						challenge: new Uint8Array(challenge),
						userVerification: 'required',
						timeout: timeoutMs,
						...(credentialId != null && {
							allowCredentials: [{ type: 'public-key', id: new Uint8Array(credentialId) }],
						}),
					},
				}),
			cancelledMessage: 'The passkey prompt was closed. Try again.',
		});
		this.#credentialId ??= new Uint8Array(credential.rawId);
		return credential;
	}
}

async function requestCredential<T>({
	request,
	cancelledMessage,
}: {
	request: () => Promise<Credential | null>;
	cancelledMessage: string;
}): Promise<T> {
	let credential: Credential | null;
	try {
		credential = await request();
	} catch (error) {
		// Browsers reject with NotAllowedError when the prompt is closed, refused or times out.
		if (error instanceof DOMException && error.name === 'NotAllowedError') {
			throw new PasskeyCancelledError(cancelledMessage, { cause: error });
		}

		throw error;
	}

	if (credential == null) {
		throw new PasskeyCancelledError(cancelledMessage);
	}

	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- DOM types return Credential; publicKey options always yield a PublicKeyCredential with the matching response.
	return credential as T;
}

/** A random WebAuthn challenge: no server checks the registrations or signatures it goes into. */
export function randomChallenge(): Uint8Array<ArrayBuffer> {
	return randomBytes(32);
}

/**
 * Prompts once through `provider`, then answers every later request with that same assertion: the
 * signatures it serializes for each candidate key come from the one prompt.
 */
export function replayFirstAssertion(provider: WebAuthnProvider): PasskeyProvider {
	let assertion: ReturnType<PasskeyProvider['get']> | null = null;
	return {
		// Opening a passkey must never create one: a new address would look like lost funds.
		create: () => Promise.reject(new Error('A passkey cannot be created while opening one.')),
		get: async (challenge) => (assertion ??= provider.get(challenge)),
	};
}
