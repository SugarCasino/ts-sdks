// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import { Secp256r1PublicKey } from '@mysten/sui/keypairs/secp256r1';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, toBase64 } from '@mysten/sui/utils';
import { type Emitter, mitt } from '@mysten/utils';
import {
	getWallets,
	type IdentifierString,
	ReadonlyWalletAccount,
	StandardConnect,
	type StandardConnectFeature,
	type StandardConnectMethod,
	type StandardConnectOutput,
	StandardDisconnect,
	type StandardDisconnectFeature,
	type StandardDisconnectMethod,
	StandardEvents,
	type StandardEventsFeature,
	type StandardEventsListeners,
	type StandardEventsOnMethod,
	SuiSignAndExecuteTransaction,
	type SuiSignAndExecuteTransactionFeature,
	type SuiSignAndExecuteTransactionMethod,
	SuiSignPersonalMessage,
	type SuiSignPersonalMessageFeature,
	type SuiSignPersonalMessageMethod,
	SuiSignTransaction,
	type SuiSignTransactionFeature,
	type SuiSignTransactionInput,
	type SuiSignTransactionMethod,
	type Wallet,
	type WalletAccount,
	type WalletIcon,
} from '@mysten/wallet-standard';
import { type ExportedWebCryptoKeypair, WebCryptoSigner } from '@mysten/webcrypto-signer';
import { utf8ToBytes } from '@noble/hashes/utils.js';
import { createStore, del, get, set, type UseStore } from 'idb-keyval';
import { NAMESPACE } from './constants.js';
import { PasskeyWalletMismatchError } from './errors.js';
import {
	type CreatePasskeyWalletOptions,
	PasskeyWalletCreate,
	type PasskeyWalletCreateFeature,
	PasskeyWalletRecover,
	type PasskeyWalletRecoverFeature,
} from './features.js';
import { deriveSigner } from './key.js';
import {
	createPasskey,
	getPasskeySecret,
	type PasskeySecret,
	type WebAuthnOptions,
} from './provider.js';

const STORAGE_KEY_PREFIX = `${NAMESPACE}:v1:`;

const DEFAULT_SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

const DEFAULT_PROMPT_TIMEOUT_MS = 60_000;

const ICON_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="6 6 180 180"><defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="#afbdce"/><stop offset="1" stop-color="#7d88a1"/></linearGradient><g id="k"><path fill-rule="evenodd" d="M116.5 91a19.5 19.5 0 1 0 39 0 19.5 19.5 0 1 0-39 0zm13.5-6a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0z"/><path d="M130.5 104h11.5v8l8 10-8 8v3l5 5.5v1.5l-4 4-6.5 7h-.5l-5.5-6.5z"/></g><mask id="m"><rect x="6" y="6" width="180" height="180" fill="#fff"/><use href="#k" stroke="#000" stroke-width="22" stroke-linejoin="round"/></mask></defs><rect x="6" y="6" width="180" height="180" rx="40" fill="url(#g)"/><g fill="#fff" stroke="#fff"><circle cx="82.5" cy="66.5" r="23.5" stroke="none"/><path mask="url(#m)" stroke="none" d="M35 137c0-21 21-36 47.5-36S130 116 130 137v2a4 4 0 0 1-4 4H39a4 4 0 0 1-4-4z"/><use href="#k" stroke-width="1.5" stroke-linejoin="round"/></g></svg>';

const ICON: WalletIcon = `data:image/svg+xml;base64,${toBase64(utf8ToBytes(ICON_SVG))}`;

type WalletEventsMap = {
	[E in keyof StandardEventsListeners]: Parameters<StandardEventsListeners[E]>[0];
};

/** Public data of the connected wallet. */
type WalletState = {
	address: string;
	publicKey: Secp256r1PublicKey;
	/** Lets the next unlock ask for this passkey directly. */
	credentialId: Uint8Array;
};

/** `WalletState` as kept in `localStorage`. */
type StoredState = {
	publicKey: string;
	credentialId: string;
};

/** Unlocked key, ready to sign until `expiresAt`. */
type Session = { signer: WebCryptoSigner; expiresAt: number };

/** `Session` as kept in IndexedDB. `privateKey` is a non-extractable CryptoKey. */
type StoredSession = ExportedWebCryptoKeypair & { expiresAt: number };

export type PasskeyWalletOptions = {
	/** One client per supported network, used to build and execute transactions. */
	clients: Array<ClientWithCoreApi>;
	/**
	 * How long a session lasts once the passkey unlocks the wallet: signatures and page reloads need
	 * no prompt until it ends. The key is kept in IndexedDB for this time. `0` keeps it in memory
	 * only, so the session ends at the next reload.
	 *
	 * @default 7 days
	 */
	sessionDurationMs?: number;
	/** Relying party and prompts of the passkeys. */
	webauthn: {
		/** Name shown in the passkey prompts, such as `My App`. */
		rpName: string;
		/**
		 * Domain the passkeys are bound to. Defaults to the current hostname. A passkey only works on
		 * its domain, so fix this value before users hold funds.
		 */
		rpId?: string;
		/**
		 * How long a passkey prompt waits for the user before it fails with `PasskeyCancelledError`.
		 * Browsers may clamp it.
		 *
		 * @default 60 seconds
		 */
		promptTimeoutMs?: number;
	};
	/** How the wallet appears in wallet lists, such as the dApp Kit connect modal. */
	wallet?: {
		/**
		 * Wallet name. dApp Kit reconnects a wallet by its name, so keep it stable.
		 *
		 * @default 'Passkey'
		 */
		name?: string;
		/** Data URL of an SVG, PNG, WebP or GIF image. Defaults to a key. */
		icon?: WalletIcon;
	};
};

/**
 * Wallet Standard wallet unlocked by a passkey.
 *
 * The wallet key is a secp256r1 key derived from the passkey with the WebAuthn PRF extension, so a
 * synced passkey opens the same wallet on every device. Once unlocked, the key is a non-extractable
 * WebCrypto key kept in IndexedDB for `sessionDurationMs`, so signatures and reloads need no
 * prompt. `localStorage` holds only the public key and credential ID. Disconnecting deletes both.
 * Browser only.
 */
export class PasskeyWallet implements Wallet {
	readonly #events: Emitter<WalletEventsMap> = mitt();
	readonly #clients: Array<ClientWithCoreApi>;
	readonly #webauthn: WebAuthnOptions;
	readonly #name: string;
	readonly #icon: WalletIcon;
	readonly #storageKey: string;
	readonly #sessionDurationMs: number;
	readonly #keyStore: UseStore | null;
	#state: WalletState | null = null;
	#session: Promise<Session> | null = null;
	#accounts: Array<ReadonlyWalletAccount> = [];
	#removeStorageListener: (() => void) | null = null;

	constructor({
		clients,
		sessionDurationMs = DEFAULT_SESSION_DURATION_MS,
		webauthn: { rpName, rpId = location.hostname, promptTimeoutMs = DEFAULT_PROMPT_TIMEOUT_MS },
		wallet: { name = 'Passkey', icon = ICON } = {},
	}: PasskeyWalletOptions) {
		if (clients.length === 0) {
			throw new Error('At least one Sui client is required.');
		}

		if (!Number.isFinite(sessionDurationMs) || sessionDurationMs < 0) {
			throw new Error('sessionDurationMs must be a finite number of milliseconds, 0 or more.');
		}

		if (!Number.isFinite(promptTimeoutMs) || promptTimeoutMs <= 0) {
			throw new Error('promptTimeoutMs must be a finite number of milliseconds, more than 0.');
		}

		this.#clients = clients;
		this.#webauthn = { rpId, rpName, timeoutMs: promptTimeoutMs };
		this.#name = name;
		this.#icon = icon;
		this.#storageKey = `${STORAGE_KEY_PREFIX}${rpId}`;
		this.#sessionDurationMs = sessionDurationMs;
		this.#keyStore = sessionDurationMs > 0 ? createStore(NAMESPACE, 'keys') : null;
		this.#accounts = this.#loadState();

		if (typeof window !== 'undefined') {
			// Follow connections and disconnections made in other tabs.
			const onStorage = (event: StorageEvent) => {
				if (event.key === this.#storageKey || event.key === null) {
					const address = this.#state?.address;
					this.#setAccounts(this.#loadState());
					if (this.#state?.address !== address) {
						this.#session = null;
					}
				}
			};
			window.addEventListener('storage', onStorage);
			this.#removeStorageListener = () => {
				window.removeEventListener('storage', onStorage);
			};
		}
	}

	get version() {
		return '1.0.0' as const;
	}

	get name() {
		return this.#name;
	}

	get icon() {
		return this.#icon;
	}

	get chains() {
		return this.#clients.map((client) => `sui:${client.network}` as const);
	}

	get accounts(): ReadonlyArray<WalletAccount> {
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Same shape: only `label?: string` differs under exactOptionalPropertyTypes.
		return this.#accounts as ReadonlyArray<WalletAccount>;
	}

	get features(): StandardConnectFeature &
		StandardDisconnectFeature &
		StandardEventsFeature &
		SuiSignTransactionFeature &
		SuiSignAndExecuteTransactionFeature &
		SuiSignPersonalMessageFeature &
		PasskeyWalletCreateFeature &
		PasskeyWalletRecoverFeature {
		return {
			[StandardConnect]: { version: '1.0.0', connect: this.#connect },
			[StandardDisconnect]: { version: '1.0.0', disconnect: this.#disconnect },
			[StandardEvents]: { version: '1.0.0', on: this.#on },
			[SuiSignTransaction]: { version: '2.0.0', signTransaction: this.#signTransaction },
			[SuiSignAndExecuteTransaction]: {
				version: '2.0.0',
				signAndExecuteTransaction: this.#signAndExecuteTransaction,
			},
			[SuiSignPersonalMessage]: {
				version: '1.1.0',
				signPersonalMessage: this.#signPersonalMessage,
			},
			[PasskeyWalletCreate]: { version: '1.0.0', create: async (input) => this.create(input) },
			[PasskeyWalletRecover]: { version: '1.0.0', recover: async () => this.recover() },
		};
	}

	/** Stops following other tabs. `registerPasskeyWallet()` calls it on unregister. */
	dispose() {
		this.#removeStorageListener?.();
		this.#removeStorageListener = null;
	}

	/** Creates a new passkey, which gives a new address, and connects it unlocked. */
	async create({ label }: CreatePasskeyWalletOptions = {}): Promise<StandardConnectOutput> {
		await this.#connectSecret(await createPasskey(this.#webauthn, label));
		return { accounts: this.accounts };
	}

	/**
	 * Opens the wallet of an existing passkey, such as one synced from another device, with a single
	 * passkey prompt, and connects it unlocked.
	 */
	async recover(): Promise<StandardConnectOutput> {
		await this.#connectSecret(await getPasskeySecret(this.#webauthn));
		return { accounts: this.accounts };
	}

	#connect: StandardConnectMethod = async (input) => {
		// Never create a wallet implicitly: an unexpected new address would look like lost funds.
		if (input?.silent !== true && this.#state == null) {
			await this.recover();
		}

		return { accounts: this.accounts };
	};

	// Forgets the wallet on this browser, so the next user of a shared browser cannot see
	// which address was used.
	#disconnect: StandardDisconnectMethod = async () => {
		this.#session = null;
		this.#state = null;
		try {
			localStorage.removeItem(this.#storageKey);
		} catch {
			// Storage is blocked: nothing was saved.
		}

		this.#setAccounts([]);
		await this.#deleteStoredSession();
	};

	#on: StandardEventsOnMethod = (event, listener) => {
		this.#events.on(event, listener);
		return () => {
			this.#events.off(event, listener);
		};
	};

	#signTransaction: SuiSignTransactionMethod = async ({ transaction, account, chain, signal }) => {
		signal?.throwIfAborted();
		this.#assertConnected(account.address);
		const { bytes } = await this.#buildTransaction(
			transaction,
			account.address,
			this.#getClient(chain),
		);
		const signer = await this.#getSigner(account.address);
		return signer.signTransaction(bytes);
	};

	#signAndExecuteTransaction: SuiSignAndExecuteTransactionMethod = async ({
		transaction,
		account,
		chain,
		signal,
	}) => {
		signal?.throwIfAborted();
		this.#assertConnected(account.address);
		const client = this.#getClient(chain);
		const { parsedTransaction, bytes } = await this.#buildTransaction(
			transaction,
			account.address,
			client,
		);
		const signer = await this.#getSigner(account.address);
		const result = await signer.signAndExecuteTransaction({
			transaction: parsedTransaction,
			client,
		});
		const executed = result.Transaction ?? result.FailedTransaction;
		const [signature] = executed.signatures;

		if (signature == null || executed.effects.bcs == null) {
			throw new Error(
				`Transaction ${executed.digest} was executed but returned no signature or effects.`,
			);
		}

		return {
			bytes: toBase64(bytes),
			signature,
			digest: executed.digest,
			effects: toBase64(executed.effects.bcs),
		};
	};

	#signPersonalMessage: SuiSignPersonalMessageMethod = async ({ message, account }) => {
		const signer = await this.#getSigner(account.address);
		return signer.signPersonalMessage(message);
	};

	async #buildTransaction(
		transaction: SuiSignTransactionInput['transaction'],
		sender: string,
		client: ClientWithCoreApi,
	) {
		const parsedTransaction = Transaction.from(await transaction.toJSON());
		parsedTransaction.setSenderIfNotSet(sender);
		return { parsedTransaction, bytes: await parsedTransaction.build({ client }) };
	}

	#getClient(chain: IdentifierString) {
		const client = this.#clients.find(({ network }) => `sui:${network}` === chain);
		if (client == null) {
			throw new Error(`Unsupported chain ${chain}. Use one of: ${this.chains.join(', ')}.`);
		}

		return client;
	}

	#assertConnected(address: string) {
		if (this.#state?.address !== address) {
			throw new Error(`Account ${address} is not connected to the passkey wallet.`);
		}

		return this.#state;
	}

	async #getSigner(address: string) {
		return this.#getSessionSigner(this.#assertConnected(address));
	}

	/** Returns the session key from memory or IndexedDB, or asks for the passkey once. */
	async #getSessionSigner(state: WalletState): Promise<WebCryptoSigner> {
		const fresh = this.#session == null;
		// Concurrent signatures share one passkey prompt.
		const session = (this.#session ??= this.#readStoredSession(state).then(
			(stored) => stored ?? this.#createSession(state),
		));
		let result: Session;
		try {
			result = await session;
		} catch (error) {
			if (this.#session === session) {
				this.#session = null;
			}

			throw error;
		}

		// A key just unlocked always signs once, even with a tiny sessionDurationMs.
		if (fresh || result.expiresAt > Date.now()) {
			return result.signer;
		}

		// Expired while the page stayed open: ask for the passkey again.
		if (this.#session === session) {
			this.#session = null;
		}

		return this.#getSessionSigner(state);
	}

	/** Asks for the passkey and starts a new session for the connected wallet. */
	async #createSession(state: WalletState): Promise<Session> {
		const secret = await getPasskeySecret(this.#webauthn, state.credentialId);
		const signer = await deriveSigner(secret.prfOutput);
		if (signer.toSuiAddress() !== state.address) {
			throw new PasskeyWalletMismatchError(
				'This passkey opens a different wallet than the connected one.',
			);
		}

		return this.#storeSession(signer);
	}

	async #connectSecret({ credentialId, prfOutput }: PasskeySecret) {
		const signer = await deriveSigner(prfOutput);
		const publicKey = signer.getPublicKey();
		this.#session = Promise.resolve(await this.#storeSession(signer));
		this.#setState({ address: publicKey.toSuiAddress(), publicKey, credentialId });
	}

	async #readStoredSession(state: WalletState): Promise<Session | null> {
		if (this.#keyStore == null) {
			return null;
		}

		try {
			const stored = await get<StoredSession>(this.#storageKey, this.#keyStore);
			if (stored == null) {
				return null;
			}

			const signer = WebCryptoSigner.import(stored);
			if (stored.expiresAt > Date.now() && signer.toSuiAddress() === state.address) {
				return { signer, expiresAt: stored.expiresAt };
			}
		} catch {
			return null;
		}

		await this.#deleteStoredSession();
		return null;
	}

	/**
	 * Saves the key in IndexedDB and returns it with its expiry. A memory-only key lasts until
	 * reload.
	 */
	async #storeSession(signer: WebCryptoSigner): Promise<Session> {
		if (this.#keyStore == null) {
			return { signer, expiresAt: Infinity };
		}

		const expiresAt = Date.now() + this.#sessionDurationMs;
		try {
			await set(
				this.#storageKey,
				{ ...signer.export(), expiresAt } satisfies StoredSession,
				this.#keyStore,
			);
		} catch {
			// IndexedDB is blocked: the key stays in memory until it expires or the page reloads.
		}

		return { signer, expiresAt };
	}

	async #deleteStoredSession() {
		if (this.#keyStore == null) {
			return;
		}

		try {
			await del(this.#storageKey, this.#keyStore);
		} catch {
			// Nothing to delete when IndexedDB is blocked.
		}
	}

	#setState(state: WalletState) {
		this.#state = state;
		this.#writeStoredState(state);
		this.#setAccounts([this.#createAccount(state)]);
	}

	#setAccounts(accounts: Array<ReadonlyWalletAccount>) {
		this.#accounts = accounts;
		this.#events.emit('change', { accounts: this.accounts });
	}

	#createAccount({ address, publicKey }: WalletState) {
		return new ReadonlyWalletAccount({
			address,
			chains: this.chains,
			icon: this.icon,
			features: [SuiSignPersonalMessage, SuiSignTransaction, SuiSignAndExecuteTransaction],
			publicKey: publicKey.toRawBytes(),
		});
	}

	/** Loads the connected wallet from storage and returns its accounts. */
	#loadState() {
		this.#state = this.#readStoredState();
		return this.#state == null ? [] : [this.#createAccount(this.#state)];
	}

	#readStoredState(): WalletState | null {
		try {
			const stored: unknown = JSON.parse(localStorage.getItem(this.#storageKey) ?? 'null');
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

			// Rejects malformed public keys before they are shown as an address.
			const publicKey = new Secp256r1PublicKey(fromBase64(stored.publicKey));
			return {
				address: publicKey.toSuiAddress(),
				publicKey,
				credentialId: fromBase64(stored.credentialId),
			};
		} catch {
			return null;
		}
	}

	#writeStoredState({ publicKey, credentialId }: WalletState) {
		const stored: StoredState = {
			publicKey: publicKey.toBase64(),
			credentialId: toBase64(credentialId),
		};

		try {
			localStorage.setItem(this.#storageKey, JSON.stringify(stored));
		} catch {
			// Storage is blocked or full: the wallet stays connected in memory until the page reloads.
		}
	}
}

/** Registers a passkey wallet with the Wallet Standard, so dApp Kit lists it with the other wallets. */
export function registerPasskeyWallet(options: PasskeyWalletOptions) {
	const wallet = new PasskeyWallet(options);
	const unregisterWallet = getWallets().register(wallet);
	const unregister = () => {
		unregisterWallet();
		wallet.dispose();
	};
	return { wallet, unregister };
}
