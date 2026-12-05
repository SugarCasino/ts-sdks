// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SuiGrpcClient } from '@mysten/sui/grpc';
import { toBase64 } from '@mysten/sui/utils';
import {
	getWallets,
	StandardDisconnect,
	type StandardDisconnectFeature,
	SuiSignPersonalMessage,
	type SuiSignPersonalMessageFeature,
	type Wallet,
} from '@mysten/wallet-standard';
import { WebCryptoSigner } from '@mysten/webcrypto-signer';
import type * as WindowWalletCore from '@mysten/window-wallet-core';
import { createJwtSession } from '@mysten/window-wallet-core';
import { getOrCreateUiWalletForStandardWallet } from '@wallet-standard/ui-registry';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FRAME_SOURCE, type FrameRequest, type FrameResponse } from '../src/host/protocol.js';
import {
	createPasskeyWallet,
	isPasskeyWallet,
	PasskeyCancelledError,
	passkeyWalletInitializer,
	PasskeyWalletPopupBlockedError,
} from '../src/index.js';
import { PasskeyWallet } from '../src/wallet/wallet.js';

const popup = vi.hoisted(() => ({
	open: vi.fn<(options: unknown) => void>(),
	send: vi.fn<(request: unknown) => Promise<unknown>>(),
}));

vi.mock('@mysten/window-wallet-core', async (importOriginal) => ({
	...(await importOriginal<typeof WindowWalletCore>()),
	DappPostMessageChannel: class {
		constructor(options: unknown) {
			popup.open(options);
		}

		send = popup.send;
	},
}));

const APP_ORIGIN = 'https://app.example.test';

const HOST_URL = 'https://wallet.example.test/';

const HOST_ORIGIN = 'https://wallet.example.test';

const STORAGE_KEY = `sui-passkey-wallet:v1:host:${HOST_ORIGIN}`;

const MESSAGE = new TextEncoder().encode('Sign in');

let frameAnswer: (request: FrameRequest) => FrameResponse | null;

let signer: WebCryptoSigner;

beforeEach(async () => {
	signer = await WebCryptoSigner.generate();
	const window = Object.assign(new EventTarget(), {
		screenX: 0,
		screenY: 0,
		outerWidth: 1280,
		open: vi.fn<() => object>(() => ({})),
	});
	vi.stubGlobal('window', window);
	vi.stubGlobal('location', { origin: APP_ORIGIN, hostname: 'app.example.test' });
	vi.stubGlobal('localStorage', memoryStorage());
	vi.stubGlobal('document', {
		body: {
			append: (frame: { load: () => void }) => {
				frame.load();
			},
		},
		createElement: () => fakeFrame(window),
	});
	localStorage.setItem(STORAGE_KEY, await connectionToken());
});

describe('PasskeyWallet', () => {
	it('refuses a host on the dApp origin', () => {
		expect(() => createWallet(`${APP_ORIGIN}/wallet`)).toThrow('must be on another origin');
	});

	it('restores the connection without a prompt', () => {
		expect(createWallet().accounts.map(({ address }) => address)).toStrictEqual([
			signer.toSuiAddress(),
		]);
	});

	it('signs through the hidden frame without opening the popup', async () => {
		frameAnswer = (request) => ({
			source: FRAME_SOURCE,
			id: request.id,
			ok: true,
			bytes: 'frame-bytes',
			signature: 'frame-signature',
		});

		await expect(signPersonalMessage(createWallet())).resolves.toStrictEqual({
			bytes: 'frame-bytes',
			signature: 'frame-signature',
		});
		expect(popup.open).not.toHaveBeenCalled();
	});

	it('opens the popup when the frame needs the user approval', async () => {
		frameAnswer = (request) => ({
			source: FRAME_SOURCE,
			id: request.id,
			ok: false,
			reason: 'approval-required',
		});
		popup.send.mockResolvedValue({
			type: 'sign-personal-message',
			bytes: 'popup-bytes',
			signature: 'popup-signature',
		});

		await expect(signPersonalMessage(createWallet())).resolves.toStrictEqual({
			bytes: 'popup-bytes',
			signature: 'popup-signature',
		});
		expect(popup.send).toHaveBeenCalledWith(
			expect.objectContaining({ type: 'sign-personal-message', message: toBase64(MESSAGE) }),
		);
	});

	it('fails with PasskeyWalletPopupBlockedError when the browser blocks the popup', async () => {
		frameAnswer = (request) => ({
			source: FRAME_SOURCE,
			id: request.id,
			ok: false,
			reason: 'approval-required',
		});
		popup.open.mockImplementationOnce(() => {
			throw new Error('Failed to open new window');
		});

		await expect(signPersonalMessage(createWallet())).rejects.toBeInstanceOf(
			PasskeyWalletPopupBlockedError,
		);
	});
});

describe('connection', () => {
	it('creates a wallet in the popup and keeps only the connection token', async () => {
		localStorage.removeItem(STORAGE_KEY);
		const token = await connectionToken();
		popup.send.mockResolvedValue({ type: 'connect', session: token });
		const uiWallet = getOrCreateUiWalletForStandardWallet(createWallet());

		const { accounts } = await createPasskeyWallet(uiWallet, { label: 'alice@example.com' });

		expect(accounts.map(({ address }) => address)).toStrictEqual([signer.toSuiAddress()]);
		expect(popup.open).toHaveBeenCalledWith(
			expect.objectContaining({
				hostOrigin: HOST_ORIGIN,
				extraRequestOptions: { create: true, label: 'alice@example.com' },
			}),
		);
		expect(localStorage.getItem(STORAGE_KEY)).toBe(token);
	});

	it('sends the dApp icon to the popup', async () => {
		localStorage.removeItem(STORAGE_KEY);
		popup.send.mockResolvedValue({ type: 'connect', session: await connectionToken() });
		const appIcon = 'data:image/svg+xml;base64,PHN2Zy8+';
		const wallet = new PasskeyWallet({
			clients: [new SuiGrpcClient({ network: 'testnet', baseUrl: 'http://127.0.0.1:1' })],
			host: { url: HOST_URL, appIcon },
		});

		await createPasskeyWallet(wallet);

		expect(popup.open).toHaveBeenCalledWith(
			expect.objectContaining({ extraRequestOptions: { appIcon, create: true } }),
		);
	});

	it('stays disconnected when the user closes the popup', async () => {
		localStorage.removeItem(STORAGE_KEY);
		popup.send.mockRejectedValue(new Error('User closed the wallet window'));
		const wallet = createWallet();

		await expect(createPasskeyWallet(wallet)).rejects.toBeInstanceOf(PasskeyCancelledError);
		expect(wallet.accounts).toStrictEqual([]);
	});

	it('forgets the connection on disconnect and ends the session in the wallet', async () => {
		const requests: Array<FrameRequest> = [];
		frameAnswer = (request) => {
			requests.push(request);
			return null;
		};
		const wallet = createWallet();

		await (wallet.features as StandardDisconnectFeature)[StandardDisconnect].disconnect();

		expect(wallet.accounts).toStrictEqual([]);
		expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
		expect(requests).toMatchObject([{ type: 'disconnect' }]);
	});

	it('ignores an expired connection token', async () => {
		localStorage.setItem(STORAGE_KEY, await connectionToken('-1s'));

		expect(createWallet().accounts).toStrictEqual([]);
	});
});

describe('dApp Kit integration', () => {
	it('registers one wallet with a client per dApp Kit network', () => {
		const client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'http://127.0.0.1:1' });
		const { unregister } = passkeyWalletInitializer({ host: { url: HOST_URL } }).initialize({
			networks: ['testnet'],
			getClient: () => client,
		});
		const registered = getWallets()
			.get()
			.filter((wallet) => isPasskeyWallet(wallet));

		expect(registered.map(({ chains }) => chains)).toStrictEqual([['sui:testnet']]);

		unregister();
		expect(
			getWallets()
				.get()
				.filter((wallet) => isPasskeyWallet(wallet)),
		).toStrictEqual([]);
	});

	it('shows the wallet name and icon from the options', () => {
		const icon = 'data:image/svg+xml;base64,PHN2Zy8+';
		const wallet = new PasskeyWallet({
			clients: [new SuiGrpcClient({ network: 'testnet', baseUrl: 'http://127.0.0.1:1' })],
			host: { url: HOST_URL },
			wallet: { name: 'My App', icon },
		});

		expect(wallet).toMatchObject({ name: 'My App', icon });
		expect(createWallet().name).toBe('Passkey');
	});

	it('rejects wallets that are not passkey wallets', async () => {
		const other: Wallet = {
			version: '1.0.0',
			name: 'Other',
			icon: createWallet().icon,
			chains: ['sui:testnet'],
			accounts: [],
			features: {},
		};

		expect(isPasskeyWallet(other)).toBe(false);
		await expect(createPasskeyWallet(other)).rejects.toThrow('Other is not a passkey wallet.');
	});
});

/** Connection token the wallet host would issue for `signer`. Its signature is not checked here. */
async function connectionToken(expirationTime = '1h') {
	return createJwtSession(
		{
			accounts: [
				{ address: signer.toSuiAddress(), publicKey: toBase64(signer.getPublicKey().toRawBytes()) },
			],
		},
		{ secretKey: new Uint8Array(32), expirationTime, issuer: HOST_ORIGIN, audience: APP_ORIGIN },
	);
}

function createWallet(url = HOST_URL) {
	return new PasskeyWallet({
		clients: [new SuiGrpcClient({ network: 'testnet', baseUrl: 'http://127.0.0.1:1' })],
		host: { url },
	});
}

async function signPersonalMessage(wallet: PasskeyWallet) {
	const [account] = wallet.accounts;
	const feature = (wallet.features as SuiSignPersonalMessageFeature)[SuiSignPersonalMessage];
	return feature.signPersonalMessage({ message: MESSAGE, account: account! });
}

/** A hidden frame whose answers come from `frameAnswer`, as messages from the wallet origin. */
function fakeFrame(window: EventTarget) {
	const frame = {
		hidden: false,
		src: '',
		listeners: new Map<string, () => void>(),
		setAttribute: () => {},
		addEventListener: (type: string, listener: () => void) => frame.listeners.set(type, listener),
		load: () => frame.listeners.get('load')?.(),
		remove: () => {},
		contentWindow: {
			postMessage: (request: FrameRequest) => {
				const data = frameAnswer(request);
				if (data != null) {
					window.dispatchEvent(new MessageEvent('message', { data, origin: HOST_ORIGIN }));
				}
			},
		},
	};
	return frame;
}

function memoryStorage() {
	const values = new Map<string, string>();
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => void values.set(key, value),
		removeItem: (key: string) => void values.delete(key),
	};
}
