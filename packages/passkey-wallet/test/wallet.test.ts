// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SuiGrpcClient } from '@mysten/sui/grpc';
import { PasskeyPublicKey } from '@mysten/sui/keypairs/passkey';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, toBase64 } from '@mysten/sui/utils';
import { verifyPersonalMessageSignature, verifyTransactionSignature } from '@mysten/sui/verify';
import {
	getWallets,
	StandardConnect,
	type StandardConnectInput,
	StandardDisconnect,
	StandardEvents,
	SuiSignAndExecuteTransaction,
	SuiSignPersonalMessage,
	SuiSignTransaction,
	type Wallet,
	type WalletAccount,
} from '@mysten/wallet-standard';
import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { getOrCreateUiWalletForStandardWallet } from '@wallet-standard/ui-registry';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	createPasskeyWallet,
	isPasskeyWallet,
	PasskeyCancelledError,
	type PasskeyConnectSignature,
	PasskeyNotConnectedError,
	passkeyWalletInitializer,
	type PasskeyWalletOptions,
} from '../src/index.js';
import { WebAuthnProvider } from '../src/provider.js';
import { PasskeyWallet } from '../src/wallet/wallet.js';

const RP_ID = 'example.test';

const STORAGE_KEY = `sui-passkey-wallet:${RP_ID}`;

const CHAIN = 'sui:testnet';

const RECIPIENT = `0x${'2'.repeat(64)}`;

// 32 zero bytes in base58.
const GAS_COIN_DIGEST = '1'.repeat(32);

// DER header of a P-256 SubjectPublicKeyInfo, before the uncompressed point.
const SPKI_HEADER = Uint8Array.from([
	0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a,
	0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00,
]);

type CreateRequest = {
	publicKey: {
		rp: { id: string; name: string };
		user: { name: string; displayName: string };
		pubKeyCredParams: Array<{ alg: number }>;
		timeout: number;
	};
};

type GetRequest = {
	publicKey: {
		rpId: string;
		challenge: Uint8Array;
		timeout: number;
		allowCredentials?: Array<{ type: string; id: Uint8Array }>;
	};
};

let authenticator: ReturnType<typeof stubAuthenticator>;

let client: SuiGrpcClient;

beforeEach(() => {
	vi.stubGlobal('localStorage', memoryStorage());
	vi.stubGlobal('window', new EventTarget());
	authenticator = stubAuthenticator();
	client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'http://127.0.0.1:1' });
});

function createWallet({
	webauthn,
	...options
}: Omit<Partial<PasskeyWalletOptions>, 'webauthn'> & {
	webauthn?: Partial<PasskeyWalletOptions['webauthn']>;
} = {}) {
	return new PasskeyWallet({
		clients: [client],
		...options,
		webauthn: { rpName: 'Example', rpId: RP_ID, ...webauthn },
	});
}

async function connect(wallet: PasskeyWallet, input?: StandardConnectInput) {
	return wallet.features[StandardConnect].connect(input);
}

async function signMessage(wallet: PasskeyWallet, account: WalletAccount | undefined) {
	const { signature } = await wallet.features[SuiSignPersonalMessage].signPersonalMessage({
		message: new Uint8Array([1]),
		account: account!,
		chain: CHAIN,
	});
	return signature;
}

function dispatchStorageEvent(key: string) {
	window.dispatchEvent(Object.assign(new Event('storage'), { key }));
}

function memoryStorage() {
	const items = new Map<string, string>();
	return {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => items.set(key, value),
		removeItem: (key: string) => items.delete(key),
	};
}

/** A fully resolved transaction, so building it needs no network call. */
function resolvedTransaction(sender: string) {
	const transaction = new Transaction();
	transaction.setSender(sender);
	transaction.setGasPrice(1000);
	transaction.setGasBudget(10_000_000);
	transaction.setGasPayment([
		{ objectId: `0x${'1'.repeat(64)}`, version: '1', digest: GAS_COIN_DIGEST },
	]);
	const [coin] = transaction.splitCoins(transaction.gas, [1]);
	transaction.transferObjects([coin], RECIPIENT);
	return { toJSON: async () => transaction.toJSON() };
}

/** Software WebAuthn authenticator with one synced P-256 passkey that signs like a browser. */
function stubAuthenticator() {
	const credentialId = Uint8Array.from([7, 8, 9]);
	const secretKey = p256.utils.randomSecretKey();
	const publicKey = p256.getPublicKey(secretKey, false);
	const create = vi.fn<(options: CreateRequest) => Promise<unknown>>(() =>
		Promise.resolve({
			rawId: credentialId.slice().buffer,
			response: { getPublicKey: () => new Uint8Array([...SPKI_HEADER, ...publicKey]).buffer },
		}),
	);
	const get = vi.fn<(options: GetRequest) => Promise<unknown>>(({ publicKey: request }) =>
		Promise.resolve(assertion(request)),
	);
	// Signs the challenge like a browser: over authenticatorData and the hash of clientDataJSON.
	const assertion = (request: GetRequest['publicKey']) => {
		// rpIdHash, flags (user present and verified), then a zero signature counter.
		const authenticatorData = new Uint8Array([
			...sha256(new TextEncoder().encode(request.rpId)),
			0x05,
			0,
			0,
			0,
			0,
		]);
		const clientDataJSON = new TextEncoder().encode(
			JSON.stringify({
				type: 'webauthn.get',
				challenge: toBase64(request.challenge)
					.replaceAll('+', '-')
					.replaceAll('/', '_')
					.replace(/=+$/u, ''),
				origin: `https://${request.rpId}`,
			}),
		);
		const signature = p256.sign(
			new Uint8Array([...authenticatorData, ...sha256(clientDataJSON)]),
			secretKey,
			{ format: 'der' },
		);
		return {
			rawId: credentialId.slice().buffer,
			response: {
				authenticatorData: authenticatorData.buffer,
				clientDataJSON: clientDataJSON.buffer,
				signature: signature.slice().buffer,
			},
		};
	};
	vi.stubGlobal('navigator', { credentials: { create, get } });

	return {
		create,
		get,
		credentialId,
		/** Address of the passkey: blake2b of the passkey flag and the compressed public key. */
		address: new PasskeyPublicKey(p256.Point.fromBytes(publicKey).toBytes(true)).toSuiAddress(),
	};
}

function isCancelled(result: PromiseSettledResult<unknown>) {
	return result.status === 'rejected' && result.reason instanceof PasskeyCancelledError;
}

/** Keeps each passkey prompt open for a moment to expose overlaps, and refuses the first ones. */
function holdPrompts({ refused = 0 }: { refused?: number } = {}) {
	const prompts = { open: 0, maxOpen: 0 };
	let left = refused;
	const hold =
		<Options>(answer: (options: Options) => Promise<unknown>) =>
		async (options: Options) => {
			const refuse = left-- > 0;
			prompts.maxOpen = Math.max(prompts.maxOpen, ++prompts.open);
			await new Promise<void>((resolve) => {
				setTimeout(resolve, 1);
			});
			prompts.open--;
			if (refuse) {
				throw new DOMException('Not allowed', 'NotAllowedError');
			}

			return answer(options);
		};
	authenticator.create.mockImplementation(hold(authenticator.create.getMockImplementation()!));
	authenticator.get.mockImplementation(hold(authenticator.get.getMockImplementation()!));
	return prompts;
}

describe('createPasskeyWallet', () => {
	it('connects a new wallet with one passkey prompt and stores only public data', async () => {
		const { accounts, credentialId } = await createPasskeyWallet({ wallet: createWallet() });
		const [account] = accounts;

		expect(credentialId).toBe(toBase64(authenticator.credentialId));

		expect(account?.chains).toEqual([CHAIN]);
		expect(account?.address).toBe(authenticator.address);
		expect(authenticator.create).toHaveBeenCalledTimes(1);
		expect(authenticator.get).not.toHaveBeenCalled();
		expect(localStorage.getItem(STORAGE_KEY)).toBe(
			JSON.stringify({
				publicKey: toBase64(new Uint8Array(account!.publicKey)),
				credentialId: toBase64(authenticator.credentialId),
			}),
		);
		expect(authenticator.create.mock.calls[0]?.[0]).toMatchObject({
			publicKey: {
				rp: { id: RP_ID, name: 'Example' },
				timeout: 60_000,
				pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
				authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
			},
		});
	});

	it('names the passkey with the label, or the relying party name by default', async () => {
		await createPasskeyWallet({ wallet: createWallet(), label: 'alice@example.com' });
		await createPasskeyWallet({ wallet: createWallet() });

		expect(authenticator.create.mock.calls[0]?.[0].publicKey).toMatchObject({
			user: { name: 'alice@example.com', displayName: 'alice@example.com' },
		});
		expect(authenticator.create.mock.calls[1]?.[0].publicKey).toMatchObject({
			user: { name: 'Example', displayName: 'Example' },
		});
	});

	it('shows the wallet name and icon from the options', () => {
		const icon = 'data:image/svg+xml;base64,PHN2Zy8+';

		expect(createWallet({ wallet: { name: 'My App', icon } })).toMatchObject({
			name: 'My App',
			icon,
		});
		expect(createWallet().name).toBe('Sign in with Passkey');
		expect(createWallet().icon).toMatch(/^data:image\/svg\+xml;base64,/u);
	});

	it('stays disconnected when the creation prompt is cancelled', async () => {
		const refused = new DOMException('Not allowed', 'NotAllowedError');
		authenticator.create.mockRejectedValueOnce(refused);
		const wallet = createWallet();

		const error = await createPasskeyWallet({ wallet }).catch((caught: unknown) => caught);

		expect(error).toBeInstanceOf(PasskeyCancelledError);
		expect(error).toHaveProperty('cause', refused);
		expect(wallet.accounts).toEqual([]);
	});
});

describe('standard:connect', () => {
	it('opens an existing passkey with two prompts, the second one for the same passkey', async () => {
		const [recovered] = (await connect(createWallet())).accounts;

		expect(recovered?.address).toBe(authenticator.address);
		expect(authenticator.create).not.toHaveBeenCalled();
		expect(authenticator.get).toHaveBeenCalledTimes(2);
		expect(authenticator.get.mock.calls[0]?.[0].publicKey).toMatchObject({ rpId: RP_ID });
		expect(authenticator.get.mock.calls[0]?.[0].publicKey).not.toHaveProperty('allowCredentials');
		expect(authenticator.get.mock.calls[1]?.[0].publicKey.allowCredentials).toEqual([
			{ type: 'public-key', id: authenticator.credentialId },
		]);
	});

	it('opens an existing passkey with one prompt when onConnect picks the address', async () => {
		const message = new TextEncoder().encode('Sign in: nonce-1');
		const seen: { signed?: PasskeyConnectSignature } = {};
		const onConnect = vi.fn<NonNullable<PasskeyWalletOptions['onConnect']>>(async (sign) => {
			seen.signed = await sign(message);
			return authenticator.address;
		});

		const [recovered] = (await connect(createWallet({ onConnect }))).accounts;

		expect(recovered?.address).toBe(authenticator.address);
		expect(authenticator.get).toHaveBeenCalledTimes(1);
		expect(seen.signed?.credentialId).toBe(toBase64(authenticator.credentialId));
		expect(seen.signed?.candidates.length).toBeGreaterThan(1);
		// The one prompt signed the app's message, serialized for the wallet's own key too.
		const own = seen.signed?.candidates.find(({ address }) => address === authenticator.address);
		await expect(
			verifyPersonalMessageSignature(message, own!.signature, {
				address: authenticator.address,
				offline: true,
			}),
		).resolves.toBeDefined();
	});

	it('asks a second time when onConnect knows none of the candidates or does not sign', async () => {
		const unknown = createWallet({
			onConnect: async (sign) => {
				await sign(new Uint8Array([1]));
				return RECIPIENT;
			},
		});
		const [recovered] = (await connect(unknown)).accounts;
		vi.stubGlobal('localStorage', memoryStorage());
		const [unsigned] = (await connect(createWallet({ onConnect: () => Promise.resolve(null) })))
			.accounts;

		expect(recovered?.address).toBe(authenticator.address);
		expect(unsigned?.address).toBe(authenticator.address);
		expect(authenticator.get).toHaveBeenCalledTimes(4);
	});

	it('lets onConnect sign only once', async () => {
		const wallet = createWallet({
			onConnect: async (sign) => {
				await sign(new Uint8Array([1]));
				await sign(new Uint8Array([2]));
				return null;
			},
		});

		await expect(connect(wallet)).rejects.toThrow('only once');
		expect(authenticator.get).toHaveBeenCalledTimes(1);
	});

	it('prompts once when onConnect signs twice at the same time', async () => {
		const wallet = createWallet({
			onConnect: async (sign) => {
				const [first, second] = await Promise.allSettled([
					sign(new Uint8Array([1])),
					sign(new Uint8Array([2])),
				]);
				expect(first.status).toBe('fulfilled');
				expect(second.status).toBe('rejected');
				return authenticator.address;
			},
		});

		await connect(wallet);

		expect(wallet.accounts[0]?.address).toBe(authenticator.address);
		expect(authenticator.get).toHaveBeenCalledTimes(1);
	});

	it('restores the wallet after a reload without a prompt', async () => {
		const [created] = (await createPasskeyWallet({ wallet: createWallet() })).accounts;

		const [account] = (await connect(createWallet(), { silent: true })).accounts;

		expect(account?.address).toBe(created?.address);
		expect(authenticator.get).not.toHaveBeenCalled();
	});

	it('forgets the wallet on disconnect and asks for a passkey at reconnect', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet({ wallet })).accounts;
		await wallet.features[StandardDisconnect].disconnect();
		expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
		expect(createWallet().accounts).toEqual([]);

		await connect(wallet);

		expect(authenticator.get).toHaveBeenCalledTimes(2);
		expect(wallet.accounts[0]?.address).toBe(account?.address);
	});

	it('reopens the wallet without a prompt after a disconnect with rememberOnDisconnect', async () => {
		const wallet = createWallet({ rememberOnDisconnect: true });
		const [account] = (await createPasskeyWallet({ wallet })).accounts;
		await wallet.features[StandardDisconnect].disconnect();
		expect(wallet.accounts).toEqual([]);
		await wallet.features[StandardDisconnect].disconnect();
		// The same entry stays, marked disconnected, however often the wallet disconnects.
		expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toMatchObject({ disconnected: true });
		// A reload after the disconnect does not reconnect on its own.
		expect(createWallet({ rememberOnDisconnect: true }).accounts).toEqual([]);
		expect((await connect(wallet, { silent: true })).accounts).toEqual([]);

		await connect(wallet);

		expect(wallet.accounts[0]?.address).toBe(account?.address);
		expect(authenticator.get).not.toHaveBeenCalled();
		expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).not.toHaveProperty('disconnected');
		// Without the option, a remembered wallet is ignored.
		await wallet.features[StandardDisconnect].disconnect();
		await connect(createWallet());
		expect(authenticator.get).toHaveBeenCalledTimes(2);
	});

	it('stays disconnected when the passkey prompt is cancelled at reconnect', async () => {
		authenticator.get.mockResolvedValueOnce(null);
		const wallet = createWallet();

		await expect(connect(wallet)).rejects.toBeInstanceOf(PasskeyCancelledError);
		expect(wallet.accounts).toEqual([]);
	});

	it('passes the passkey timeout to every prompt', async () => {
		const wallet = createWallet({ webauthn: { promptTimeoutMs: 120_000 } });
		await createPasskeyWallet({ wallet });
		await wallet.features[StandardDisconnect].disconnect();
		await connect(wallet);

		expect(authenticator.create.mock.calls[0]?.[0].publicKey).toMatchObject({ timeout: 120_000 });
		expect(authenticator.get.mock.calls[0]?.[0].publicKey).toMatchObject({ timeout: 120_000 });
		expect(() => createWallet({ webauthn: { promptTimeoutMs: 0 } })).toThrow(
			new RangeError('promptTimeoutMs must be a finite number of milliseconds, more than 0.'),
		);
	});

	it('rejects an empty client list', () => {
		expect(() => createWallet({ clients: [] })).toThrow(
			new RangeError('At least one Sui client is required.'),
		);
	});

	it('ignores malformed stored data', () => {
		localStorage.setItem(STORAGE_KEY, JSON.stringify({ publicKey: 'AAAA', credentialId: 'AAAA' }));

		expect(createWallet().accounts).toEqual([]);
	});
});

describe('prompts', () => {
	it('asks for the passkey of the wallet at every signature', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet({ wallet })).accounts;

		await signMessage(wallet, account);
		await signMessage(wallet, account);

		expect(authenticator.get).toHaveBeenCalledTimes(2);
		expect(authenticator.get.mock.calls[0]?.[0].publicKey.allowCredentials).toEqual([
			{ type: 'public-key', id: authenticator.credentialId },
		]);
	});

	it('queues concurrent signatures, one prompt each', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet({ wallet })).accounts;
		const prompts = holdPrompts({ refused: 1 });

		const results = await Promise.allSettled([
			signMessage(wallet, account),
			signMessage(wallet, account),
		]);

		expect(results.map(({ status }) => status)).toEqual(['rejected', 'fulfilled']);
		expect(authenticator.get).toHaveBeenCalledTimes(2);
		expect(prompts.maxOpen).toBe(1);
	});

	it('shares one prompt and one onConnect call between overlapping connects', async () => {
		const onConnect = vi.fn<NonNullable<PasskeyWalletOptions['onConnect']>>(async (sign) => {
			await sign(new Uint8Array([1]));
			return authenticator.address;
		});
		const wallet = createWallet({ onConnect });
		holdPrompts();

		const outputs = await Promise.all([connect(wallet), connect(wallet)]);

		expect(outputs.map(({ accounts }) => accounts[0]?.address)).toEqual([
			authenticator.address,
			authenticator.address,
		]);
		expect(onConnect).toHaveBeenCalledTimes(1);
		expect(authenticator.get).toHaveBeenCalledTimes(1);
	});

	it('rejects overlapping connects together when the prompt is refused, then asks again', async () => {
		const wallet = createWallet();
		holdPrompts({ refused: 1 });

		const results = await Promise.allSettled([connect(wallet), connect(wallet)]);

		expect(results.map((result) => isCancelled(result))).toEqual([true, true]);
		expect(authenticator.get).toHaveBeenCalledTimes(1);
		expect((await connect(wallet)).accounts).toHaveLength(1);
	});

	it('creates one passkey for overlapping creations', async () => {
		const wallet = createWallet();
		holdPrompts();

		const [first, second] = await Promise.all([
			createPasskeyWallet({ wallet }),
			createPasskeyWallet({ wallet }),
		]);

		expect(authenticator.create).toHaveBeenCalledTimes(1);
		expect(second).toEqual(first);
	});

	it('rejects overlapping creations together when the prompt is refused, then asks again', async () => {
		const wallet = createWallet();
		holdPrompts({ refused: 1 });

		const results = await Promise.allSettled([
			createPasskeyWallet({ wallet }),
			createPasskeyWallet({ wallet }),
		]);

		expect(results.map((result) => isCancelled(result))).toEqual([true, true]);
		expect(authenticator.create).toHaveBeenCalledTimes(1);
		expect((await createPasskeyWallet({ wallet })).accounts).toHaveLength(1);
	});

	it.each([
		{ refused: 0, signature: 'fulfilled' },
		{ refused: 1, signature: 'rejected' },
	])('queues a creation after a $signature signature', async ({ refused, signature }) => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet({ wallet })).accounts;
		const prompts = holdPrompts({ refused });

		const results = await Promise.allSettled([
			signMessage(wallet, account),
			createPasskeyWallet({ wallet }),
		]);

		expect(results.map(({ status }) => status)).toEqual([signature, 'fulfilled']);
		expect(prompts.maxOpen).toBe(1);
	});

	it('skips the prompt of a queued signature when a creation replaced its account', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet({ wallet })).accounts;
		// Another passkey, so the creation gives another address.
		authenticator = stubAuthenticator();
		holdPrompts();

		await Promise.all([
			createPasskeyWallet({ wallet }),
			expect(signMessage(wallet, account)).rejects.toBeInstanceOf(PasskeyNotConnectedError),
		]);

		expect(authenticator.get).not.toHaveBeenCalled();
	});

	it('connects the created wallet without a prompt when connecting during a creation', async () => {
		const wallet = createWallet();
		holdPrompts();

		const [, { accounts }] = await Promise.all([createPasskeyWallet({ wallet }), connect(wallet)]);

		expect(accounts[0]?.address).toBe(authenticator.address);
		expect(authenticator.get).not.toHaveBeenCalled();
	});

	it('connects the created wallet when a creation starts before the connect prompts', async () => {
		const wallet = createWallet();
		holdPrompts();

		const [{ accounts }] = await Promise.all([connect(wallet), createPasskeyWallet({ wallet })]);

		expect(accounts[0]?.address).toBe(authenticator.address);
		expect(authenticator.get).not.toHaveBeenCalled();
	});

	it('asks for an existing passkey when the creation it waited for is refused', async () => {
		const wallet = createWallet();
		const prompts = holdPrompts({ refused: 1 });

		const [created, connected] = await Promise.allSettled([
			createPasskeyWallet({ wallet }),
			connect(wallet),
		]);

		expect(created.status).toBe('rejected');
		expect(connected.status).toBe('fulfilled');
		expect(authenticator.get).toHaveBeenCalledTimes(2);
		expect(prompts.maxOpen).toBe(1);
	});

	it('queues a creation after both prompts of a connect', async () => {
		const wallet = createWallet();
		const prompts = holdPrompts();

		const answer = authenticator.get.getMockImplementation()!;
		const creations: Array<Promise<unknown>> = [];
		// The creation starts while the first prompt of the connect is open.
		authenticator.get.mockImplementationOnce(async (options) => {
			creations.push(createPasskeyWallet({ wallet }));
			return answer(options);
		});

		await connect(wallet);
		await Promise.all(creations);

		expect(prompts.maxOpen).toBe(1);
		expect(authenticator.get).toHaveBeenCalledTimes(2);
		expect(authenticator.create.mock.invocationCallOrder[0]).toBeGreaterThan(
			authenticator.get.mock.invocationCallOrder[1]!,
		);
	});

	it('lets onConnect create a wallet and sign with it', async () => {
		const wallet = createWallet({
			onConnect: async () => {
				const [account] = (await createPasskeyWallet({ wallet })).accounts;
				await signMessage(wallet, account);
				return account!.address;
			},
		});

		expect((await connect(wallet)).accounts[0]?.address).toBe(authenticator.address);
	});

	it('skips the prompt of a queued signature aborted while it waits', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet({ wallet })).accounts;
		const controller = new AbortController();
		const answer = authenticator.get.getMockImplementation()!;
		authenticator.get.mockImplementationOnce(async (options) => {
			controller.abort();
			return answer(options);
		});

		const results = await Promise.allSettled([
			signMessage(wallet, account),
			wallet.features[SuiSignTransaction].signTransaction({
				transaction: resolvedTransaction(account!.address),
				account: account!,
				chain: CHAIN,
				signal: controller.signal,
			}),
		]);

		expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'rejected']);
		expect(authenticator.get).toHaveBeenCalledTimes(1);
	});

	it('stays connected and asks again at the next action when the prompt is refused', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet({ wallet })).accounts;
		const refused = new DOMException('Not allowed', 'NotAllowedError');
		authenticator.get.mockRejectedValueOnce(refused);

		const error = await signMessage(wallet, account).catch((caught: unknown) => caught);

		expect(error).toBeInstanceOf(PasskeyCancelledError);
		expect(error).toHaveProperty('cause', refused);
		expect(error).toHaveProperty('name', 'PasskeyCancelledError');
		expect(wallet.accounts).toHaveLength(1);
		await expect(signMessage(wallet, account)).resolves.toBeTypeOf('string');
	});
});

describe('storage', () => {
	it('keeps the wallet connected in memory when storage writes fail', async () => {
		vi.stubGlobal('localStorage', {
			getItem: () => null,
			setItem: () => {
				throw new DOMException('Storage is disabled', 'SecurityError');
			},
			removeItem: () => null,
		});
		const wallet = createWallet();

		const [account] = (await createPasskeyWallet({ wallet })).accounts;

		await expect(signMessage(wallet, account)).resolves.toBeTypeOf('string');
	});

	it('follows a disconnect made in another tab', async () => {
		const firstTab = createWallet();
		await createPasskeyWallet({ wallet: firstTab });
		const secondTab = createWallet();
		const onChange = vi.fn<(input: { accounts?: ReadonlyArray<unknown> }) => void>();
		secondTab.features[StandardEvents].on('change', onChange);

		await firstTab.features[StandardDisconnect].disconnect();
		dispatchStorageEvent(STORAGE_KEY);

		expect(secondTab.accounts).toEqual([]);
		expect(onChange).toHaveBeenCalledWith({ accounts: [] });
	});

	it('ignores storage events for other keys and after dispose', async () => {
		const firstTab = createWallet();
		await createPasskeyWallet({ wallet: firstTab });
		const secondTab = createWallet();
		await firstTab.features[StandardDisconnect].disconnect();

		dispatchStorageEvent('another-key');
		secondTab.dispose();
		dispatchStorageEvent(STORAGE_KEY);

		expect(secondTab.accounts).toHaveLength(1);
	});
});

describe('signing', () => {
	it('signs a personal message verifiable for the wallet address', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet({ wallet })).accounts;
		const message = new TextEncoder().encode('Sign in');

		const { signature } = await wallet.features[SuiSignPersonalMessage].signPersonalMessage({
			message,
			account: account!,
			chain: CHAIN,
		});
		const publicKey = await verifyPersonalMessageSignature(message, signature, {
			address: account!.address,
			offline: true,
		});

		expect(publicKey.toSuiAddress()).toBe(account?.address);
	});

	it('signs a transaction verifiable for the wallet address', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet({ wallet })).accounts;

		const { bytes, signature } = await wallet.features[SuiSignTransaction].signTransaction({
			transaction: resolvedTransaction(account!.address),
			account: account!,
			chain: CHAIN,
		});
		const publicKey = await verifyTransactionSignature(fromBase64(bytes), signature, {
			address: account!.address,
			offline: true,
		});

		expect(publicKey.toSuiAddress()).toBe(account?.address);
	});

	it('executes the signed transaction on the client of the requested chain', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet({ wallet })).accounts;
		const effects = Uint8Array.from([1, 2, 3]);
		const execute = vi
			.spyOn(client.core, 'executeTransaction')
			.mockImplementation(({ signatures }) => {
				const executed = { digest: 'digest', signatures, effects: { bcs: effects } };
				// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the fields the wallet reads are mocked.
				return Promise.resolve({ $kind: 'Transaction', Transaction: executed } as never);
			});

		const result = await wallet.features[SuiSignAndExecuteTransaction].signAndExecuteTransaction({
			transaction: resolvedTransaction(account!.address),
			account: account!,
			chain: CHAIN,
		});

		expect(execute).toHaveBeenCalledWith({
			transaction: fromBase64(result.bytes),
			signatures: [result.signature],
			include: { transaction: true, effects: true },
		});
		expect(result).toMatchObject({ digest: 'digest', effects: toBase64(effects) });
	});

	it('rejects accounts that are not connected', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet({ wallet })).accounts;
		await wallet.features[StandardDisconnect].disconnect();

		await expect(signMessage(wallet, account)).rejects.toThrow(
			new PasskeyNotConnectedError(
				`Account ${account!.address} is not connected to the passkey wallet.`,
			),
		);
	});

	it('rejects chains without a client', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet({ wallet })).accounts;

		await expect(
			wallet.features[SuiSignTransaction].signTransaction({
				transaction: resolvedTransaction(account!.address),
				account: account!,
				chain: 'sui:mainnet',
			}),
		).rejects.toThrow(new RangeError(`Unsupported chain sui:mainnet. Use one of: ${CHAIN}.`));
	});
});

describe('dApp Kit integration', () => {
	it('registers one wallet with a client per dApp Kit network', () => {
		const { unregister } = passkeyWalletInitializer({
			webauthn: { rpName: 'Example', rpId: RP_ID },
		}).initialize({ networks: ['testnet'], getClient: () => client });
		const registered = getWallets()
			.get()
			.filter((wallet) => isPasskeyWallet(wallet));

		expect(registered).toHaveLength(1);
		expect(registered[0]?.chains).toEqual([CHAIN]);

		unregister();
		expect(
			getWallets()
				.get()
				.filter((wallet) => isPasskeyWallet(wallet)),
		).toEqual([]);
	});

	it('creates through a dApp Kit UiWallet', async () => {
		const wallet = createWallet();
		const uiWallet = getOrCreateUiWalletForStandardWallet(wallet);
		expect(isPasskeyWallet(uiWallet)).toBe(true);

		const [created] = (await createPasskeyWallet({ wallet: uiWallet, label: 'alice@example.com' }))
			.accounts;
		expect(authenticator.create.mock.calls[0]?.[0].publicKey).toMatchObject({
			user: { name: 'alice@example.com' },
		});

		await wallet.features[StandardDisconnect].disconnect();
		const [recovered] = (await connect(wallet)).accounts;
		expect(recovered?.address).toBe(created?.address);
	});

	it('rejects wallets that are not passkey wallets', async () => {
		const other: Wallet = {
			version: '1.0.0',
			name: 'Other',
			icon: createWallet().icon,
			chains: [CHAIN],
			accounts: [],
			features: {},
		};

		expect(isPasskeyWallet(other)).toBe(false);
		await expect(createPasskeyWallet({ wallet: other })).rejects.toThrow(
			new TypeError('Other is not a passkey wallet.'),
		);
		await expect(
			createPasskeyWallet({ wallet: getOrCreateUiWalletForStandardWallet(other) }),
		).rejects.toThrow(new TypeError('Other is not a passkey wallet.'));
	});
});

describe('WebAuthnProvider', () => {
	it('gives the credential ID only once a passkey was picked', async () => {
		const provider = new WebAuthnProvider({
			options: { rpId: RP_ID, rpName: 'Example', timeoutMs: 1000 },
		});
		expect(() => provider.credentialId).toThrow('No passkey was created or picked yet.');

		await provider.get(new Uint8Array(32));

		expect(provider.credentialId).toEqual(authenticator.credentialId);
	});
});
