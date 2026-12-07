// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SuiGrpcClient } from '@mysten/sui/grpc';
import { toBase64 } from '@mysten/sui/utils';
import { verifyPersonalMessageSignature } from '@mysten/sui/verify';
import { WebCryptoSigner } from '@mysten/webcrypto-signer';
import type * as WindowWalletCore from '@mysten/window-wallet-core';
import { createJwtSession } from '@mysten/window-wallet-core';
import { assert, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	createHostContext,
	createPasskeyWalletHost,
	handleFrameRequest,
	type HostContext,
	type PasskeyWalletHostOptions,
} from '../src/host/host.js';
import { FRAME_SOURCE } from '../src/host/protocol.js';

const savedKeys = vi.hoisted(() => new Map<string, unknown>());

vi.mock('idb-keyval', () => ({
	createStore: () => 'store',
	get: vi.fn<(key: string) => Promise<unknown>>((key) => Promise.resolve(savedKeys.get(key))),
	set: vi.fn<(key: string, value: unknown) => Promise<void>>((key, value) =>
		Promise.resolve(void savedKeys.set(key, value)),
	),
	del: vi.fn<(key: string) => Promise<void>>((key) => Promise.resolve(void savedKeys.delete(key))),
}));

const popupRequest = vi.hoisted(() => ({ extraRequestOptions: undefined as unknown }));

vi.mock('@mysten/window-wallet-core', async (importOriginal) => ({
	...(await importOriginal<typeof WindowWalletCore>()),
	WalletPostMessageChannel: {
		fromUrlHash: () => ({
			getRequestData: () => ({
				appName: 'Example',
				appUrl: 'https://app.example.test/play',
				payload: { type: 'connect' },
				extraRequestOptions: popupRequest.extraRequestOptions,
			}),
			close: () => {},
		}),
	},
}));

const WALLET_ORIGIN = 'https://wallet.example.test';

const APP_ORIGIN = 'https://app.example.test';

const STORAGE_KEY = 'sui-passkey-wallet:v1:wallet.example.test';

const MESSAGE = new TextEncoder().encode('Sign in');

beforeEach(() => {
	savedKeys.clear();
	vi.stubGlobal('window', { isSecureContext: true });
	vi.stubGlobal('location', { origin: WALLET_ORIGIN, hostname: 'wallet.example.test' });
	vi.stubGlobal('localStorage', {
		getItem: () => null,
		setItem: () => null,
		removeItem: () => null,
	});
});

describe('createHostContext', () => {
	it.each([
		['no origin', [], 'allowedOrigins must list'],
		['its own origin', [WALLET_ORIGIN], 'must run on its own origin'],
		['a URL with a path', [`${APP_ORIGIN}/play`], 'is not an origin'],
	])('refuses %s in allowedOrigins', (_, allowedOrigins, message) => {
		expect(() => createHostContext(hostOptions({ allowedOrigins }))).toThrow(message);
	});

	it('refuses sessions without a policy', () => {
		expect(() => createHostContext(withoutPolicy(hostOptions()))).toThrow('policy must decide');
	});

	it('refuses every silent signature without sessions and a policy', () => {
		const context = createHostContext(withoutPolicy(hostOptions({ sessionDurationMs: 0 })));
		expect(
			context.policy({
				kind: 'personal-message',
				message: new Uint8Array(),
				origin: APP_ORIGIN,
				address: '0x1',
				chain: 'sui:testnet',
			}),
		).toBe(false);
	});

	it('refuses an insecure context', () => {
		vi.stubGlobal('window', { isSecureContext: false });
		expect(() => createHostContext(hostOptions())).toThrow('needs a secure context');
	});
});

describe('popup', () => {
	const ICON = 'data:image/png;base64,iVBORw0KGgo=';

	it.each([
		['an image data URL', ICON, ICON],
		['a remote URL', 'https://tracker.example.test/icon.png', null],
		['a script data URL', 'data:text/html;base64,PHNjcmlwdD4=', null],
		['nothing', undefined, null],
	])('shows the dApp icon only when it is %s', async (_, appIcon, shown) => {
		popupRequest.extraRequestOptions = { appIcon };
		const window: { isSecureContext: boolean; opener: object; parent?: unknown } = {
			isSecureContext: true,
			opener: {},
		};
		window.parent = window;
		vi.stubGlobal('window', window);
		vi.stubGlobal('location', {
			origin: WALLET_ORIGIN,
			hostname: 'wallet.example.test',
			hash: '#r',
		});

		const host = await createPasskeyWalletHost(hostOptions());

		assert(host.mode === 'popup', 'Expected the popup.');
		expect(host.request).toMatchObject({ kind: 'connect', appName: 'Example', appIcon: shown });
	});
});

describe('handleFrameRequest', () => {
	it('signs without a prompt during a session when the policy allows it', async () => {
		const policy = vi.fn<NonNullable<PasskeyWalletHostOptions['policy']>>(() => true);
		const { context, signer, request } = await openSession({ policy });

		const response = await handleFrameRequest(context, APP_ORIGIN, request);

		assert(response?.ok === true, 'Expected a signature.');
		expect(policy).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'personal-message', origin: APP_ORIGIN, message: MESSAGE }),
		);
		await expect(
			verifyPersonalMessageSignature(MESSAGE, response.signature, {
				address: signer.toSuiAddress(),
				offline: true,
			}),
		).resolves.toBeDefined();
	});

	it('asks for approval when the policy refuses the request', async () => {
		const { context, request } = await openSession({ policy: () => false });

		await expect(handleFrameRequest(context, APP_ORIGIN, request)).resolves.toMatchObject({
			ok: false,
			reason: 'approval-required',
		});
	});

	it('asks for approval when the session expired', async () => {
		const { context, request } = await openSession({ expiresAt: Date.now() - 1 });

		await expect(handleFrameRequest(context, APP_ORIGIN, request)).resolves.toMatchObject({
			ok: false,
			reason: 'approval-required',
		});
	});

	it('ignores origins it does not serve', async () => {
		const { context, request } = await openSession();

		await expect(
			handleFrameRequest(context, 'https://evil.example.test', request),
		).resolves.toBeNull();
	});

	it('refuses a connection issued to another dApp', async () => {
		const other = 'https://other.example.test';
		const { context, request } = await openSession({ allowedOrigins: [APP_ORIGIN, other] });

		await expect(handleFrameRequest(context, other, request)).resolves.toMatchObject({
			ok: false,
			reason: 'invalid-request',
		});
	});

	it('ends the session on disconnect', async () => {
		const { context } = await openSession();

		await handleFrameRequest(context, APP_ORIGIN, {
			source: FRAME_SOURCE,
			id: 'request-2',
			type: 'disconnect',
		});

		expect(savedKeys.has(STORAGE_KEY)).toBe(false);
	});
});

function hostOptions(overrides: Partial<PasskeyWalletHostOptions> = {}): PasskeyWalletHostOptions {
	return {
		clients: [new SuiGrpcClient({ network: 'testnet', baseUrl: 'http://127.0.0.1:1' })],
		allowedOrigins: [APP_ORIGIN],
		policy: () => true,
		sessionDurationMs: 60_000,
		webauthn: { rpName: 'Example' },
		...overrides,
	};
}

function withoutPolicy(options: PasskeyWalletHostOptions) {
	delete options.policy;
	return options;
}

/** Starts a session for a new key and returns a frame request to sign `MESSAGE` with it. */
async function openSession({
	expiresAt = Date.now() + 60_000,
	...overrides
}: Partial<PasskeyWalletHostOptions> & { expiresAt?: number } = {}): Promise<{
	context: HostContext;
	signer: WebCryptoSigner;
	request: unknown;
}> {
	const context = createHostContext(hostOptions(overrides));
	const signer = await WebCryptoSigner.generate();
	savedKeys.set(STORAGE_KEY, { ...signer.export(), expiresAt });
	const session = await createJwtSession(
		{
			accounts: [
				{
					address: signer.toSuiAddress(),
					publicKey: toBase64(signer.getPublicKey().toRawBytes()),
				},
			],
		},
		{
			secretKey: await context.jwtSecret,
			expirationTime: '1h',
			issuer: WALLET_ORIGIN,
			audience: APP_ORIGIN,
		},
	);
	return {
		context,
		signer,
		request: {
			source: FRAME_SOURCE,
			id: 'request-1',
			type: 'sign-personal-message',
			address: signer.toSuiAddress(),
			chain: 'sui:testnet',
			session,
			message: toBase64(MESSAGE),
		},
	};
}
