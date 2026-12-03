// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { utf8ToBytes } from '@noble/hashes/utils.js';
import { NAMESPACE } from './constants.js';
import { PasskeyCancelledError, PasskeyPrfUnsupportedError } from './errors.js';

/**
 * Input of the WebAuthn PRF extension. A synced passkey returns the same output for it on every
 * device.
 */
const PRF_INPUT = utf8ToBytes(`${NAMESPACE}/v1`);

const PRF_UNSUPPORTED =
	'This passkey cannot unlock a wallet. Use a passkey manager that supports the PRF extension, such as iCloud Keychain or Google Password Manager.';

/** Relying party and prompt timeout of every passkey request. */
export type WebAuthnOptions = { rpId: string; rpName: string; timeoutMs: number };

export type PasskeySecret = {
	credentialId: Uint8Array;
	/** 32-byte PRF output, the secret the wallet key is derived from. */
	prfOutput: Uint8Array;
};

/**
 * Creates a discoverable passkey and returns its PRF output. Asks a second time only when the
 * authenticator cannot evaluate PRF during creation.
 */
export async function createPasskey(
	options: WebAuthnOptions,
	label = options.rpName,
): Promise<PasskeySecret> {
	const { rpId, rpName, timeoutMs } = options;
	const credential = await requestCredential(
		async () =>
			navigator.credentials.create({
				publicKey: {
					rp: { id: rpId, name: rpName },
					user: {
						id: crypto.getRandomValues(new Uint8Array(16)),
						name: label,
						displayName: label,
					},
					// No server verifies the attestation: the PRF output alone defines the wallet.
					challenge: crypto.getRandomValues(new Uint8Array(32)),
					pubKeyCredParams: [
						{ alg: -7, type: 'public-key' },
						{ alg: -257, type: 'public-key' },
					],
					authenticatorSelection: {
						residentKey: 'required',
						requireResidentKey: true,
						userVerification: 'required',
					},
					extensions: { prf: { eval: { first: PRF_INPUT } } },
					timeout: timeoutMs,
				},
			}),
		'Passkey creation was cancelled. Try again to create your wallet.',
	);
	const credentialId = new Uint8Array(credential.rawId);
	const prf = credential.getClientExtensionResults().prf;

	if (prf?.results != null) {
		return { credentialId, prfOutput: toBytes(prf.results.first) };
	}

	if (prf?.enabled !== true) {
		throw new PasskeyPrfUnsupportedError(PRF_UNSUPPORTED);
	}

	return getPasskeySecret(options, credentialId);
}

/**
 * Asks for a passkey and returns its PRF output. Without `credentialId`, the user picks any passkey
 * of the relying party, which recovers a wallet on a new browser.
 */
export async function getPasskeySecret(
	{ rpId, timeoutMs }: WebAuthnOptions,
	credentialId?: Uint8Array,
): Promise<PasskeySecret> {
	const credential = await requestCredential(
		async () =>
			navigator.credentials.get({
				publicKey: {
					rpId,
					challenge: crypto.getRandomValues(new Uint8Array(32)),
					userVerification: 'required',
					extensions: { prf: { eval: { first: PRF_INPUT } } },
					timeout: timeoutMs,
					...(credentialId != null && {
						allowCredentials: [{ type: 'public-key', id: new Uint8Array(credentialId) }],
					}),
				},
			}),
		'The passkey prompt was closed. Try again to unlock your wallet.',
	);
	const results = credential.getClientExtensionResults().prf?.results;

	if (results == null) {
		throw new PasskeyPrfUnsupportedError(PRF_UNSUPPORTED);
	}

	return { credentialId: new Uint8Array(credential.rawId), prfOutput: toBytes(results.first) };
}

async function requestCredential(
	request: () => Promise<Credential | null>,
	cancelledMessage: string,
) {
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

	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- DOM types return Credential; publicKey options always yield a PublicKeyCredential.
	return credential as PublicKeyCredential;
}

function toBytes(source: BufferSource) {
	return ArrayBuffer.isView(source)
		? new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
		: new Uint8Array(source);
}
