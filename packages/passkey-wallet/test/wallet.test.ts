// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, toBase64 } from '@mysten/sui/utils';
import { verifyPersonalMessageSignature, verifyTransactionSignature } from '@mysten/sui/verify';
import {
	getWallets,
	StandardConnect,
	StandardDisconnect,
	StandardEvents,
	SuiSignAndExecuteTransaction,
	SuiSignPersonalMessage,
	SuiSignTransaction,
	type Wallet,
	type WalletAccount,
} from '@mysten/wallet-standard';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { getOrCreateUiWalletForStandardWallet } from '@wallet-standard/ui-registry';
import * as idb from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	createPasskeyWallet,
	isPasskeyWallet,
	PasskeyCancelledError,
	PasskeyPrfUnsupportedError,
	passkeyWalletInitializer,
	PasskeyWalletMismatchError,
	type PasskeyWalletOptions,
} from '../src/index.js';
import { PasskeyWallet } from '../src/wallet/wallet.js';

const savedKeys = vi.hoisted(() => new Map<string, unknown>());

vi.mock('idb-keyval', () => ({
	createStore: () => 'store',
	get: vi.fn<(key: string) => Promise<unknown>>((key) => Promise.resolve(savedKeys.get(key))),
	set: vi.fn<(key: string, value: unknown) => Promise<void>>((key, value) =>
		Promise.resolve(void savedKeys.set(key, value)),
	),
	del: vi.fn<(key: string) => Promise<void>>((key) => Promise.resolve(void savedKeys.delete(key))),
}));

const RP_ID = 'example.test';

const STORAGE_KEY = `sui-passkey-wallet:v1:${RP_ID}`;

const CHAIN = 'sui:testnet';

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

const RECIPIENT = `0x${'2'.repeat(64)}`;

// 32 zero bytes in base58.
const GAS_COIN_DIGEST = '1'.repeat(32);

type PrfRequest = {
	publicKey: {
		allowCredentials?: Array<{ id: Uint8Array }>;
		extensions: { prf: { eval: { first: Uint8Array } } };
	};
};

let authenticator: ReturnType<typeof stubAuthenticator>;

let client: SuiGrpcClient;

beforeEach(() => {
	savedKeys.clear();
	vi.stubGlobal('localStorage', memoryStorage());
	vi.stubGlobal('window', new EventTarget());
	authenticator = stubAuthenticator();
	client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'http://127.0.0.1:1' });
});

describe('createPasskeyWallet', () => {
	it('connects a new wallet with one passkey prompt and stores only public data', async () => {
		const [account] = (await createPasskeyWallet(createWallet())).accounts;

		expect(account?.chains).toEqual([CHAIN]);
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
				authenticatorSelection: { userVerification: 'required' },
			},
		});
		expect(authenticator.create.mock.calls[0]?.[0].publicKey.extensions.prf.eval.first).toEqual(
			new TextEncoder().encode('sui-passkey-wallet/v1'),
		);
	});

	it('names the passkey with the label, or the relying party name by default', async () => {
		await createPasskeyWallet(createWallet(), { label: 'alice@example.com' });
		await createPasskeyWallet(createWallet());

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
		expect(createWallet().name).toBe('Passkey');
		expect(createWallet().icon).toMatch(/^data:image\/svg\+xml;base64,/u);
	});

	it('asks once more when the passkey cannot evaluate PRF at creation', async () => {
		authenticator = stubAuthenticator({ prfOnCreate: false });

		const { accounts } = await createPasskeyWallet(createWallet());

		expect(accounts).toHaveLength(1);
		expect(authenticator.get).toHaveBeenCalledTimes(1);
		expect(authenticator.get.mock.calls[0]?.[0].publicKey.allowCredentials).toEqual([
			{ type: 'public-key', id: authenticator.credentialId },
		]);
	});

	it('rejects passkeys without PRF support', async () => {
		authenticator = stubAuthenticator({ prfSupported: false });
		const wallet = createWallet();

		await expect(createPasskeyWallet(wallet)).rejects.toBeInstanceOf(PasskeyPrfUnsupportedError);
		expect(wallet.accounts).toEqual([]);
	});
});

describe('recovery on a new browser', () => {
	it('opens the wallet created on another device with one passkey prompt', async () => {
		const [created] = (await createPasskeyWallet(createWallet())).accounts;
		vi.stubGlobal('localStorage', memoryStorage());

		const [recovered] = (await createWallet().features[StandardConnect].connect()).accounts;

		expect(recovered?.address).toBe(created?.address);
		expect(authenticator.get).toHaveBeenCalledTimes(1);
		expect(authenticator.get.mock.calls[0]?.[0].publicKey).toMatchObject({ rpId: RP_ID });
		expect(authenticator.get.mock.calls[0]?.[0].publicKey).not.toHaveProperty('allowCredentials');
	});
});

describe('standard:connect', () => {
	it('restores the wallet after a reload and signs without a prompt', async () => {
		const [created] = (await createPasskeyWallet(createWallet())).accounts;

		const reloaded = createWallet();
		const [account] = (await reloaded.features[StandardConnect].connect({ silent: true })).accounts;
		await signMessage(reloaded, account);

		expect(account?.address).toBe(created?.address);
		expect(authenticator.get).not.toHaveBeenCalled();
	});

	it('asks for the passkey at every signature by default and saves no key', async () => {
		const wallet = new PasskeyWallet({
			clients: [client],
			webauthn: { rpName: 'Example', rpId: RP_ID },
		});
		const [account] = (await createPasskeyWallet(wallet)).accounts;

		await signMessage(wallet, account);
		await signMessage(wallet, account);
		await Promise.all([signMessage(wallet, account), signMessage(wallet, account)]);

		expect(savedKeys.size).toBe(0);
		expect(authenticator.get).toHaveBeenCalledTimes(4);
		expect(authenticator.get.mock.calls[0]?.[0].publicKey.allowCredentials).toEqual([
			{ type: 'public-key', id: authenticator.credentialId },
		]);
	});

	it('queues concurrent signatures without a session, one prompt each', async () => {
		const wallet = createWallet({ sessionDurationMs: 0 });
		const [account] = (await createPasskeyWallet(wallet)).accounts;
		const answer = authenticator.get.getMockImplementation()!;
		const refused = new DOMException('Not allowed', 'NotAllowedError');
		let open = 0;
		let maxOpen = 0;
		// Each prompt stays open for a moment to expose overlaps. The first one is refused.
		const holdOpen = async () => {
			maxOpen = Math.max(maxOpen, ++open);
			await new Promise<void>((resolve) => {
				setTimeout(resolve, 1);
			});
			open--;
		};
		authenticator.get
			.mockImplementationOnce(async () => {
				await holdOpen();
				throw refused;
			})
			.mockImplementation(async (options) => {
				await holdOpen();
				return answer(options);
			});

		const results = await Promise.allSettled([
			signMessage(wallet, account),
			signMessage(wallet, account),
		]);

		expect(results.map(({ status }) => status)).toEqual(['rejected', 'fulfilled']);
		expect(authenticator.get).toHaveBeenCalledTimes(2);
		expect(maxOpen).toBe(1);
	});

	it('skips the prompt of a queued signature aborted while it waits', async () => {
		const wallet = createWallet({ sessionDurationMs: 0 });
		const [account] = (await createPasskeyWallet(wallet)).accounts;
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

	it('deletes a key saved by an earlier session when sessions are off', async () => {
		await createPasskeyWallet(createWallet());
		expect(savedKeys.size).toBe(1);

		createWallet({ sessionDurationMs: 0 });
		await vi.waitFor(() => {
			expect(savedKeys.size).toBe(0);
		});
	});

	it('asks again once the saved key has expired', async () => {
		await createPasskeyWallet(createWallet({ sessionDurationMs: 1000 }));
		vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1001);
		const reloaded = createWallet({ sessionDurationMs: 1000 });

		await signMessage(reloaded, reloaded.accounts[0]);

		expect(authenticator.get).toHaveBeenCalledTimes(1);
		expect(savedKeys.size).toBe(1);
	});

	it('asks again when the key expires while the page stays open', async () => {
		const wallet = createWallet({ sessionDurationMs: 1000 });
		const [account] = (await createPasskeyWallet(wallet)).accounts;
		await signMessage(wallet, account);
		expect(authenticator.get).not.toHaveBeenCalled();

		vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1001);
		await signMessage(wallet, account);
		await signMessage(wallet, account);

		expect(authenticator.get).toHaveBeenCalledTimes(1);
	});

	it('stays connected and asks again at the next action when the passkey prompt is refused', async () => {
		await createPasskeyWallet(createWallet({ sessionDurationMs: 1000 }));
		vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1001);
		const reloaded = createWallet({ sessionDurationMs: 1000 });
		const refused = new DOMException('Not allowed', 'NotAllowedError');
		authenticator.get.mockRejectedValueOnce(refused);

		const error = await signMessage(reloaded, reloaded.accounts[0]).catch(
			(caught: unknown) => caught,
		);
		expect(error).toBeInstanceOf(PasskeyCancelledError);
		expect(error).toHaveProperty('cause', refused);
		expect(error).toHaveProperty('name', 'PasskeyCancelledError');
		expect(reloaded.accounts).toHaveLength(1);

		await expect(signMessage(reloaded, reloaded.accounts[0])).resolves.toBeTypeOf('string');
		expect(authenticator.get).toHaveBeenCalledTimes(2);
	});

	it('shares one passkey prompt between concurrent signatures', async () => {
		await createPasskeyWallet(createWallet());
		savedKeys.clear();
		const reloaded = createWallet();
		const [account] = reloaded.accounts;

		await Promise.all([signMessage(reloaded, account), signMessage(reloaded, account)]);

		expect(authenticator.get).toHaveBeenCalledTimes(1);
	});

	it('forgets the wallet on disconnect and asks for a passkey at reconnect', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet(wallet)).accounts;
		await wallet.features[StandardDisconnect].disconnect();
		expect(savedKeys.size).toBe(0);
		expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

		const reloaded = createWallet();
		expect(reloaded.accounts).toEqual([]);

		await wallet.features[StandardConnect].connect();
		expect(authenticator.get).toHaveBeenCalledTimes(1);
		expect(authenticator.get.mock.calls[0]?.[0].publicKey).not.toHaveProperty('allowCredentials');
		expect(wallet.accounts[0]?.address).toBe(account?.address);

		await signMessage(wallet, wallet.accounts[0]);
		expect(authenticator.get).toHaveBeenCalledTimes(1);
	});

	it('stays disconnected when the passkey prompt is cancelled at reconnect', async () => {
		const wallet = createWallet();
		await createPasskeyWallet(wallet);
		await wallet.features[StandardDisconnect].disconnect();
		authenticator.get.mockResolvedValueOnce(null);

		await expect(wallet.features[StandardConnect].connect()).rejects.toBeInstanceOf(
			PasskeyCancelledError,
		);
		expect(wallet.accounts).toEqual([]);
	});

	it('recovers instead of creating a wallet when none is known', async () => {
		const { accounts } = await createWallet().features[StandardConnect].connect();

		expect(accounts).toHaveLength(1);
		expect(authenticator.create).not.toHaveBeenCalled();
	});

	it('rejects a passkey that opens another wallet', async () => {
		await createPasskeyWallet(createWallet());
		savedKeys.clear();
		const reloaded = createWallet();
		authenticator.replaceSecret();

		await expect(signMessage(reloaded, reloaded.accounts[0])).rejects.toBeInstanceOf(
			PasskeyWalletMismatchError,
		);
	});

	it('rejects an invalid session duration', () => {
		expect(() => createWallet({ sessionDurationMs: -1 })).toThrow('sessionDurationMs');
	});

	it('passes the passkey timeout to every prompt', async () => {
		const wallet = createWallet({
			webauthn: { promptTimeoutMs: 120_000 },
			sessionDurationMs: 0,
		});
		await createPasskeyWallet(wallet);
		await wallet.features[StandardDisconnect].disconnect();
		await wallet.features[StandardConnect].connect();

		expect(authenticator.create.mock.calls[0]?.[0].publicKey).toMatchObject({ timeout: 120_000 });
		expect(authenticator.get.mock.calls[0]?.[0].publicKey).toMatchObject({ timeout: 120_000 });
		expect(() => createWallet({ webauthn: { promptTimeoutMs: 0 } })).toThrow('promptTimeoutMs');
	});

	it('ignores malformed stored data', () => {
		localStorage.setItem(STORAGE_KEY, JSON.stringify({ publicKey: 'AAAA', credentialId: 'AAAA' }));

		expect(createWallet().accounts).toEqual([]);
	});
});

describe('storage', () => {
	it('keeps the wallet connected in memory when storage writes fail', async () => {
		vi.stubGlobal('localStorage', {
			getItem: () => null,
			setItem: () => {
				throw new DOMException('Storage is disabled', 'SecurityError');
			},
		});
		const wallet = createWallet();

		const [account] = (await createPasskeyWallet(wallet)).accounts;

		await expect(signMessage(wallet, account)).resolves.toBeTypeOf('string');
	});

	it('keeps the key in memory when IndexedDB fails', async () => {
		vi.mocked(idb.set).mockRejectedValueOnce(new DOMException('Blocked', 'SecurityError'));
		vi.mocked(idb.get).mockRejectedValueOnce(new DOMException('Blocked', 'SecurityError'));
		const wallet = createWallet();

		const [account] = (await createPasskeyWallet(wallet)).accounts;
		await signMessage(wallet, account);
		const reloaded = createWallet();
		await signMessage(reloaded, reloaded.accounts[0]);

		expect(savedKeys.size).toBe(1);
		expect(authenticator.get).toHaveBeenCalledTimes(1);
	});

	it('follows a disconnect made in another tab', async () => {
		const firstTab = createWallet();
		await createPasskeyWallet(firstTab);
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
		await createPasskeyWallet(firstTab);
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
		const [account] = (await createPasskeyWallet(wallet)).accounts;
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
		const [account] = (await createPasskeyWallet(wallet)).accounts;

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
		const [account] = (await createPasskeyWallet(wallet)).accounts;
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
		const [account] = (await createPasskeyWallet(wallet)).accounts;
		await wallet.features[StandardDisconnect].disconnect();

		await expect(signMessage(wallet, account)).rejects.toThrow(
			'is not connected to the passkey wallet',
		);
	});

	it('rejects chains without a client', async () => {
		const wallet = createWallet();
		const [account] = (await createPasskeyWallet(wallet)).accounts;

		await expect(
			wallet.features[SuiSignTransaction].signTransaction({
				transaction: resolvedTransaction(account!.address),
				account: account!,
				chain: 'sui:mainnet',
			}),
		).rejects.toThrow('Unsupported chain sui:mainnet');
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

		const [created] = (await createPasskeyWallet(uiWallet, { label: 'alice@example.com' }))
			.accounts;
		expect(authenticator.create.mock.calls[0]?.[0].publicKey).toMatchObject({
			user: { name: 'alice@example.com' },
		});

		await wallet.features[StandardDisconnect].disconnect();
		const [recovered] = (await wallet.features[StandardConnect].connect()).accounts;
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
		await expect(createPasskeyWallet(other)).rejects.toThrow('Other is not a passkey wallet.');
	});
});

function createWallet({
	webauthn,
	...options
}: Omit<Partial<PasskeyWalletOptions>, 'webauthn'> & {
	webauthn?: Partial<PasskeyWalletOptions['webauthn']>;
} = {}) {
	return new PasskeyWallet({
		clients: [client],
		sessionDurationMs: SESSION_DURATION_MS,
		...options,
		webauthn: { rpName: 'Example', rpId: RP_ID, ...webauthn },
	});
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

/** Software WebAuthn authenticator with one synced passkey whose PRF is HMAC-SHA256. */
function stubAuthenticator({ prfOnCreate = true, prfSupported = true } = {}) {
	const credentialId = Uint8Array.from([7, 8, 9]);
	let secret = crypto.getRandomValues(new Uint8Array(32));
	const prf = ({ publicKey }: PrfRequest) =>
		hmac(sha256, secret, publicKey.extensions.prf.eval.first);
	const create = vi.fn<(options: PrfRequest) => Promise<unknown>>((options) =>
		Promise.resolve({
			rawId: credentialId.slice().buffer,
			getClientExtensionResults: () => {
				if (!prfSupported) {
					return {};
				}

				return {
					prf: { enabled: true, ...(prfOnCreate && { results: { first: prf(options) } }) },
				};
			},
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

	return {
		create,
		get,
		credentialId,
		/** Simulates the user picking a passkey of another wallet. */
		replaceSecret: () => {
			secret = crypto.getRandomValues(new Uint8Array(32));
		},
	};
}
