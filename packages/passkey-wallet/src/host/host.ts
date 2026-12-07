// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import { Secp256r1PublicKey } from '@mysten/sui/keypairs/secp256r1';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, toBase64 } from '@mysten/sui/utils';
import { type ExportedWebCryptoKeypair, WebCryptoSigner } from '@mysten/webcrypto-signer';
import {
	createJwtSession,
	verifyJwtSession,
	WalletPostMessageChannel,
} from '@mysten/window-wallet-core';
import { createStore, del, get, set, type UseStore } from 'idb-keyval';
import { NAMESPACE } from '../constants.js';
import { PasskeyWalletMismatchError } from '../errors.js';
import { deriveSigner } from '../key.js';
import { createPasskey, getPasskeySecret, type WebAuthnOptions } from '../provider.js';
import { previewTransaction, type TransactionPreview } from './preview.js';
import {
	FRAME_SOURCE,
	type FrameRequest,
	type FrameResponse,
	type PopupRequestOptions,
} from './protocol.js';

const STORAGE_KEY_PREFIX = `${NAMESPACE}:v1:`;

const DEFAULT_PROMPT_TIMEOUT_MS = 60_000;

const APP_ICON_PATTERN = /^data:image\/(?:png|svg\+xml|webp|gif);base64,[\d+/A-Za-z]+={0,2}$/u;

const MAX_APP_ICON_LENGTH = 100_000;

/** How long a dApp stays connected. Signatures still follow `sessionDurationMs`. */
const CONNECTION_DURATION = '30d';

/** Public data of the connected wallet, as this page keeps it in `localStorage`. */
type StoredState = {
	publicKey: string;
	credentialId: string;
};

/** Unlocked key as this page keeps it in IndexedDB. `privateKey` is a non-extractable CryptoKey. */
type StoredSession = ExportedWebCryptoKeypair & { expiresAt: number };

/** A signature asked by a dApp, as the policy and the approval screen see it. */
export type PasskeyWalletHostSignRequest = { origin: string; address: string; chain: string } & (
	| { kind: 'transaction'; bytes: Uint8Array; transaction: Transaction }
	| { kind: 'personal-message'; message: Uint8Array }
);

/** A request shown in the popup, waiting for the user to approve it with the passkey. */
export type PasskeyWalletHostRequest = (
	| { kind: 'connect' | 'create'; origin: string }
	| (PasskeyWalletHostSignRequest & { kind: 'personal-message' })
	| (PasskeyWalletHostSignRequest & {
			kind: 'transaction';
			/** Simulation of the transaction, to show what it changes. Never rejects. */
			preview: Promise<TransactionPreview>;
	  })
) & {
	appName: string;
	/** The dApp's icon as a PNG, SVG, WebP or GIF data URL, or `null` when it sent none. */
	appIcon: string | null;
};

export type PasskeyWalletHostOptions = {
	/**
	 * One client per network the dApps use. The popup simulates each transaction with the client of
	 * its chain, to show the balance changes and the network fee before the user approves it.
	 */
	clients: Array<ClientWithCoreApi>;
	/**
	 * Exact origins of the dApps allowed to use this wallet, such as `https://app.example.com`. Never
	 * the wallet's own origin: the wallet must run apart from the dApp's scripts.
	 */
	allowedOrigins: Array<string>;
	/**
	 * Decides which signatures the hidden frame gives without a prompt while a session is open.
	 * Anything it refuses opens the popup, where the user reviews the request and unlocks with the
	 * passkey. A script injected in an allowed dApp can send any request, so allow only what it may
	 * sign unseen, such as calls to your own packages with a limit. Required when `sessionDurationMs`
	 * is more than `0`. Without sessions the frame never signs, so it is unused.
	 */
	policy?: (request: PasskeyWalletHostSignRequest) => boolean | Promise<boolean>;
	/**
	 * How long an unlock lasts. The frame signs only during a session. `0` keeps no session, so every
	 * signature opens the popup.
	 *
	 * @default 0
	 */
	sessionDurationMs?: number;
	/** Relying party and prompts of the passkeys. */
	webauthn: {
		/** Name shown in the passkey prompts. */
		rpName: string;
		/**
		 * Domain the passkeys are bound to. Defaults to the wallet's hostname. Keep it the wallet's own
		 * hostname, never a parent domain the dApp could also use.
		 */
		rpId?: string;
		/** @default 60 seconds */
		promptTimeoutMs?: number;
	};
};

/** What the wallet page shows, from how it was opened. */
export type PasskeyWalletHost =
	/** Hidden frame of a dApp: answers signature requests, shows nothing. */
	| { mode: 'frame'; stop: () => void }
	/** Popup opened by a dApp: show `request`, then call `approve()` or `reject()`. */
	| {
			mode: 'popup';
			request: PasskeyWalletHostRequest;
			/** Asks for the passkey and answers the dApp. The popup closes on success. */
			approve: () => Promise<void>;
			reject: () => void;
	  }
	/** Popup with a request this wallet refuses, such as one from an origin it does not allow. */
	| { mode: 'invalid'; reason: string }
	/** Opened directly, not from a dApp. `address` is the wallet last opened on this browser. */
	| { mode: 'idle'; address: string | null };

/** Resolved options and storage of a wallet host. */
export type HostContext = {
	clients: ReadonlyArray<ClientWithCoreApi>;
	allowedOrigins: ReadonlyArray<string>;
	policy: NonNullable<PasskeyWalletHostOptions['policy']>;
	sessionDurationMs: number;
	webauthn: WebAuthnOptions;
	storageKey: string;
	keyStore: UseStore;
	jwtSecret: Promise<CryptoKey>;
};

/**
 * Starts the wallet page that a dApp opens in a hidden frame and in popups. The passkey, the
 * derived key and the session stay on this origin: the dApp's scripts can ask for signatures, never
 * for the key. Throws if the page is not isolated from the dApps it serves.
 */
export async function createPasskeyWalletHost(
	options: PasskeyWalletHostOptions,
): Promise<PasskeyWalletHost> {
	const context = createHostContext(options);

	if (window.parent !== window) {
		const onMessage = (event: MessageEvent) => {
			// Serves only the page that embeds it.
			if (event.source !== window.parent) {
				return;
			}

			void handleFrameRequest(context, event.origin, event.data).then((response) => {
				if (response != null) {
					window.parent.postMessage(response, event.origin);
				}
			});
		};
		window.addEventListener('message', onMessage);
		return {
			mode: 'frame',
			stop: () => {
				window.removeEventListener('message', onMessage);
			},
		};
	}

	if (window.opener == null || location.hash.length <= 1) {
		return { mode: 'idle', address: readState(context)?.address ?? null };
	}

	let channel: WalletPostMessageChannel;
	try {
		channel = WalletPostMessageChannel.fromUrlHash();
	} catch {
		return { mode: 'invalid', reason: 'This request is malformed.' };
	}

	return openPopupRequest(context, channel);
}

export function createHostContext({
	clients,
	allowedOrigins,
	policy,
	sessionDurationMs = 0,
	webauthn: { rpName, rpId = location.hostname, promptTimeoutMs = DEFAULT_PROMPT_TIMEOUT_MS },
}: PasskeyWalletHostOptions): HostContext {
	if (!window.isSecureContext) {
		throw new Error('The passkey wallet host needs a secure context (https:// or localhost).');
	}

	if (clients.length === 0) {
		throw new Error('clients must list one Sui client per network the dApps use.');
	}

	if (allowedOrigins.length === 0) {
		throw new Error('allowedOrigins must list the origins of the dApps that use this wallet.');
	}

	for (const origin of allowedOrigins) {
		if (URL.parse(origin)?.origin !== origin) {
			throw new Error(`${origin} is not an origin. Use the form https://app.example.com.`);
		}

		if (origin === location.origin) {
			throw new Error(
				'The passkey wallet host must run on its own origin, apart from the dApps it serves.',
			);
		}
	}

	if (!Number.isFinite(sessionDurationMs) || sessionDurationMs < 0) {
		throw new Error('sessionDurationMs must be a finite number of milliseconds, 0 or more.');
	}

	if (policy != null && typeof policy !== 'function') {
		throw new TypeError('policy must be a function.');
	}

	if (sessionDurationMs > 0 && policy == null) {
		throw new TypeError(
			'policy must decide which signatures the wallet gives without a prompt during a session.',
		);
	}

	if (!Number.isFinite(promptTimeoutMs) || promptTimeoutMs <= 0) {
		throw new Error('promptTimeoutMs must be a finite number of milliseconds, more than 0.');
	}

	const keyStore = createStore(NAMESPACE, 'keys');
	return {
		clients,
		allowedOrigins,
		// Without a policy, every signature opens the popup.
		policy: policy ?? (() => false),
		sessionDurationMs,
		webauthn: { rpId, rpName, timeoutMs: promptTimeoutMs },
		storageKey: `${STORAGE_KEY_PREFIX}${rpId}`,
		keyStore,
		jwtSecret: loadJwtSecret(keyStore),
	};
}

/**
 * Answers a request from a dApp's hidden frame. Signs only with an open session and when the policy
 * allows it, else asks the dApp to open the popup. Ignores other origins and other messages.
 */
export async function handleFrameRequest(
	context: HostContext,
	origin: string,
	data: unknown,
): Promise<FrameResponse | null> {
	if (!context.allowedOrigins.includes(origin) || !isFrameRequest(data)) {
		return null;
	}

	const { id } = data;
	if (data.type === 'disconnect') {
		clearState(context);
		await deleteSession(context);
		return null;
	}

	const reply = (reason: 'approval-required' | 'invalid-request'): FrameResponse => ({
		source: FRAME_SOURCE,
		id,
		ok: false,
		reason,
	});

	try {
		const session = await verifyJwtSession(data.session, await context.jwtSecret);
		const account = session.payload.accounts.find(({ address }) => address === data.address);
		if (
			session.aud !== origin ||
			account == null ||
			account.chains?.includes(data.chain) === false
		) {
			return reply('invalid-request');
		}
	} catch {
		return reply('invalid-request');
	}

	const signer = await readSession(context, data.address);
	if (signer == null) {
		return reply('approval-required');
	}

	let request: PasskeyWalletHostSignRequest;
	try {
		request = parseSignRequest(origin, data.address, data.chain, data);
	} catch {
		return reply('invalid-request');
	}

	try {
		if (!(await context.policy(request))) {
			return reply('approval-required');
		}
	} catch {
		return reply('approval-required');
	}

	try {
		const { bytes, signature } = await sign(signer, request);
		return { source: FRAME_SOURCE, id, ok: true, bytes, signature };
	} catch {
		return reply('approval-required');
	}
}

async function openPopupRequest(
	context: HostContext,
	channel: WalletPostMessageChannel,
): Promise<PasskeyWalletHost> {
	const { appName, appUrl, payload, extraRequestOptions } = channel.getRequestData();
	const origin = new URL(appUrl).origin;
	const appIcon = readAppIcon(extraRequestOptions);
	const reject = (reason = 'User rejected the request') => {
		channel.close({ type: 'reject', reason });
	};
	// Ignores arguments, so `onClick={reject}` never sends the click event as the reason.
	const rejectByUser = () => {
		reject();
	};

	// The answer only ever goes to `appUrl`, so a page that lies about it gets nothing back.
	if (!context.allowedOrigins.includes(origin)) {
		return { mode: 'invalid', reason: `${origin} is not allowed to use this wallet.` };
	}

	if (payload.type === 'connect') {
		const create = isCreateRequest(extraRequestOptions) ? extraRequestOptions : null;
		return {
			mode: 'popup',
			request: { kind: create == null ? 'connect' : 'create', origin, appName, appIcon },
			approve: async () => {
				const secret =
					create == null
						? await getPasskeySecret(context.webauthn)
						: await createPasskey(context.webauthn, create.label ?? context.webauthn.rpName);
				const signer = await deriveSigner(secret.prfOutput);
				writeState(context, signer, secret.credentialId);
				await storeSession(context, signer);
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
						expirationTime: CONNECTION_DURATION,
						issuer: location.origin,
						audience: origin,
					},
				);
				channel.close({ type: 'resolve', data: { type: 'connect', session } });
			},
			reject: rejectByUser,
		};
	}

	if (payload.type === 'sign-and-execute-transaction') {
		reject('This wallet signs only. The dApp executes the transaction.');
		return { mode: 'invalid', reason: 'This wallet signs only.' };
	}

	let request: PasskeyWalletHostSignRequest;
	try {
		await channel.verifyJwtSession(await context.jwtSecret);
		request = parseSignRequest(
			origin,
			payload.address,
			payload.chain,
			payload.type === 'sign-transaction'
				? { type: payload.type, bytes: payload.transaction }
				: { type: payload.type, message: payload.message },
		);
	} catch {
		reject('Reconnect the wallet.');
		return { mode: 'invalid', reason: 'This connection expired. Reconnect from the app.' };
	}

	return {
		mode: 'popup',
		request:
			request.kind === 'transaction'
				? {
						...request,
						appName,
						appIcon,
						preview: previewTransaction(
							context.clients,
							request.chain,
							request.bytes,
							request.address,
						),
					}
				: { ...request, appName, appIcon },
		approve: async () => {
			const signer = await unlock(context, request.address);
			const { bytes, signature } = await sign(signer, request);
			channel.close({
				type: 'resolve',
				data: { type: payload.type, bytes, signature },
			});
		},
		reject: rejectByUser,
	};
}

function parseSignRequest(
	origin: string,
	address: string,
	chain: string,
	data:
		| { type: 'sign-transaction'; bytes: string }
		| { type: 'sign-personal-message'; message: string },
): PasskeyWalletHostSignRequest {
	if (data.type === 'sign-transaction') {
		const bytes = fromBase64(data.bytes);
		return {
			origin,
			address,
			chain,
			kind: 'transaction',
			bytes,
			transaction: Transaction.from(bytes),
		};
	}

	return {
		origin,
		address,
		chain,
		kind: 'personal-message',
		message: fromBase64(data.message),
	};
}

async function sign(signer: WebCryptoSigner, request: PasskeyWalletHostSignRequest) {
	return request.kind === 'transaction'
		? signer.signTransaction(request.bytes)
		: signer.signPersonalMessage(request.message);
}

/** Asks for the passkey of `address`, then keeps the key for the session. */
async function unlock(context: HostContext, address: string) {
	const state = readState(context);
	// After the wallet's storage was cleared, the user picks the passkey.
	const secret = await getPasskeySecret(
		context.webauthn,
		state?.address === address ? state.credentialId : undefined,
	);
	const signer = await deriveSigner(secret.prfOutput);
	if (signer.toSuiAddress() !== address) {
		throw new PasskeyWalletMismatchError(
			'This passkey opens a different wallet than the connected one.',
		);
	}

	writeState(context, signer, secret.credentialId);
	await storeSession(context, signer);
	return signer;
}

async function loadJwtSecret(keyStore: UseStore): Promise<CryptoKey> {
	const key = `${STORAGE_KEY_PREFIX}jwt-secret`;
	try {
		const stored = await get<CryptoKey>(key, keyStore);
		if (stored != null) {
			return stored;
		}
	} catch {
		// IndexedDB is blocked: connections last until the page reloads.
	}

	const secret = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, [
		'sign',
		'verify',
	]);
	try {
		await set(key, secret, keyStore);
	} catch {
		// Kept in memory only.
	}

	return secret;
}

async function readSession(context: HostContext, address: string) {
	if (context.sessionDurationMs === 0) {
		return null;
	}

	try {
		const stored = await get<StoredSession>(context.storageKey, context.keyStore);
		if (stored != null && stored.expiresAt > Date.now()) {
			const signer = WebCryptoSigner.import(stored);
			if (signer.toSuiAddress() === address) {
				return signer;
			}
		}
	} catch {
		return null;
	}

	return null;
}

async function storeSession(context: HostContext, signer: WebCryptoSigner) {
	if (context.sessionDurationMs === 0) {
		return;
	}

	try {
		await set(
			context.storageKey,
			{
				...signer.export(),
				expiresAt: Date.now() + context.sessionDurationMs,
			} satisfies StoredSession,
			context.keyStore,
		);
	} catch {
		// IndexedDB is blocked: every signature opens the popup.
	}
}

async function deleteSession(context: HostContext) {
	try {
		await del(context.storageKey, context.keyStore);
	} catch {
		// Nothing to delete when IndexedDB is blocked.
	}
}

function readState(context: HostContext) {
	try {
		const stored: unknown = JSON.parse(localStorage.getItem(context.storageKey) ?? 'null');
		if (
			typeof stored !== 'object' ||
			stored == null ||
			!('publicKey' in stored) ||
			!('credentialId' in stored) ||
			typeof stored.publicKey !== 'string' ||
			typeof stored.credentialId !== 'string'
		) {
			return null;
		}

		return {
			address: new Secp256r1PublicKey(fromBase64(stored.publicKey)).toSuiAddress(),
			credentialId: fromBase64(stored.credentialId),
		};
	} catch {
		return null;
	}
}

function writeState(context: HostContext, signer: WebCryptoSigner, credentialId: Uint8Array) {
	const stored: StoredState = {
		publicKey: signer.getPublicKey().toBase64(),
		credentialId: toBase64(credentialId),
	};
	try {
		localStorage.setItem(context.storageKey, JSON.stringify(stored));
	} catch {
		// Storage is blocked: the next unlock lets the user pick the passkey.
	}
}

function clearState(context: HostContext) {
	try {
		localStorage.removeItem(context.storageKey);
	} catch {
		// Nothing was saved.
	}
}

function isCreateRequest(options: unknown): options is PopupRequestOptions & { create: true } {
	return (
		typeof options === 'object' && options != null && 'create' in options && options.create === true
	);
}

/** The dApp's icon, only as an image data URL: a remote URL would let the dApp track the popup. */
function readAppIcon(options: unknown) {
	if (
		typeof options !== 'object' ||
		options == null ||
		!('appIcon' in options) ||
		typeof options.appIcon !== 'string' ||
		options.appIcon.length > MAX_APP_ICON_LENGTH ||
		!APP_ICON_PATTERN.test(options.appIcon)
	) {
		return null;
	}

	return options.appIcon;
}

function isFrameRequest(data: unknown): data is FrameRequest {
	if (
		typeof data !== 'object' ||
		data == null ||
		!('source' in data) ||
		data.source !== FRAME_SOURCE ||
		!('id' in data) ||
		typeof data.id !== 'string' ||
		!('type' in data)
	) {
		return false;
	}

	if (data.type === 'disconnect') {
		return true;
	}

	const signing =
		'address' in data &&
		typeof data.address === 'string' &&
		'chain' in data &&
		typeof data.chain === 'string' &&
		'session' in data &&
		typeof data.session === 'string';
	return (
		signing &&
		((data.type === 'sign-transaction' && 'bytes' in data && typeof data.bytes === 'string') ||
			(data.type === 'sign-personal-message' &&
				'message' in data &&
				typeof data.message === 'string'))
	);
}
