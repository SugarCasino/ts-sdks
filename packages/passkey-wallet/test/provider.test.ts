// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PasskeyCancelledError, PasskeyPrfUnsupportedError } from '../src/index.js';
import { deriveSigner } from '../src/key.js';
import { createPasskey, getPasskeySecret, type WebAuthnOptions } from '../src/provider.js';

const WEBAUTHN: WebAuthnOptions = {
	rpId: 'wallet.example.test',
	rpName: 'Example',
	timeoutMs: 60_000,
};

type PrfRequest = {
	publicKey: {
		allowCredentials?: Array<{ id: Uint8Array }>;
		extensions: { prf: { eval: { first: Uint8Array } } };
	};
};

let authenticator: ReturnType<typeof stubAuthenticator>;

beforeEach(() => {
	authenticator = stubAuthenticator();
});

describe('createPasskey', () => {
	it('creates a discoverable passkey bound to the relying party, with user verification', async () => {
		await createPasskey(WEBAUTHN);

		expect(authenticator.create).toHaveBeenCalledTimes(1);
		expect(authenticator.get).not.toHaveBeenCalled();
		expect(authenticator.create.mock.calls[0]?.[0]).toMatchObject({
			publicKey: {
				rp: { id: WEBAUTHN.rpId, name: 'Example' },
				user: { name: 'Example', displayName: 'Example' },
				timeout: 60_000,
				authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
			},
		});
		expect(authenticator.create.mock.calls[0]?.[0].publicKey.extensions.prf.eval.first).toEqual(
			new TextEncoder().encode('sui-passkey-wallet/v1'),
		);
	});

	it('names the passkey with the label', async () => {
		await createPasskey(WEBAUTHN, 'alice@example.com');

		expect(authenticator.create.mock.calls[0]?.[0].publicKey).toMatchObject({
			user: { name: 'alice@example.com', displayName: 'alice@example.com' },
		});
	});

	it('asks once more, for the new passkey only, when PRF is not evaluated at creation', async () => {
		authenticator = stubAuthenticator({ prfOnCreate: false });

		await createPasskey(WEBAUTHN);

		expect(authenticator.get).toHaveBeenCalledTimes(1);
		expect(authenticator.get.mock.calls[0]?.[0].publicKey.allowCredentials).toEqual([
			{ type: 'public-key', id: authenticator.credentialId },
		]);
	});

	it('rejects passkeys without PRF support', async () => {
		authenticator = stubAuthenticator({ prfSupported: false });

		await expect(createPasskey(WEBAUTHN)).rejects.toBeInstanceOf(PasskeyPrfUnsupportedError);
	});
});

describe('getPasskeySecret', () => {
	it('opens the same wallet as the passkey created on another device', async () => {
		const created = await createPasskey(WEBAUTHN);

		const recovered = await getPasskeySecret(WEBAUTHN);

		expect((await deriveSigner(recovered.prfOutput)).toSuiAddress()).toBe(
			(await deriveSigner(created.prfOutput)).toSuiAddress(),
		);
		expect(authenticator.get.mock.calls[0]?.[0].publicKey).toMatchObject({
			rpId: WEBAUTHN.rpId,
			userVerification: 'required',
		});
		expect(authenticator.get.mock.calls[0]?.[0].publicKey).not.toHaveProperty('allowCredentials');
	});

	it('asks for one passkey when its credential ID is known', async () => {
		await getPasskeySecret(WEBAUTHN, authenticator.credentialId);

		expect(authenticator.get.mock.calls[0]?.[0].publicKey.allowCredentials).toEqual([
			{ type: 'public-key', id: authenticator.credentialId },
		]);
	});

	it('maps a closed prompt to PasskeyCancelledError', async () => {
		const closed = new DOMException('The prompt was closed.', 'NotAllowedError');
		authenticator.get.mockRejectedValueOnce(closed);

		await expect(getPasskeySecret(WEBAUTHN)).rejects.toMatchObject({
			name: 'PasskeyCancelledError',
			cause: closed,
		});
		await expect(getPasskeySecret(WEBAUTHN)).resolves.toBeDefined();
	});

	it('maps a missing credential to PasskeyCancelledError', async () => {
		authenticator.get.mockResolvedValueOnce(null);

		await expect(getPasskeySecret(WEBAUTHN)).rejects.toBeInstanceOf(PasskeyCancelledError);
	});
});

/** Software WebAuthn authenticator with one synced passkey whose PRF is HMAC-SHA256. */
function stubAuthenticator({ prfOnCreate = true, prfSupported = true } = {}) {
	const credentialId = Uint8Array.from([7, 8, 9]);
	const secret = crypto.getRandomValues(new Uint8Array(32));
	const prf = ({ publicKey }: PrfRequest) =>
		hmac(sha256, secret, publicKey.extensions.prf.eval.first);
	const create = vi.fn<(options: PrfRequest) => Promise<unknown>>((options) =>
		Promise.resolve({
			rawId: credentialId.slice().buffer,
			getClientExtensionResults: () =>
				prfSupported
					? { prf: { enabled: true, ...(prfOnCreate && { results: { first: prf(options) } }) } }
					: {},
		}),
	);
	const get = vi.fn<(options: PrfRequest) => Promise<unknown>>((options) =>
		Promise.resolve({
			rawId: credentialId.slice().buffer,
			getClientExtensionResults: () =>
				prfSupported ? { prf: { results: { first: prf(options).buffer } } } : {},
		}),
	);
	vi.stubGlobal('navigator', { credentials: { create, get } });
	return { create, get, credentialId };
}
