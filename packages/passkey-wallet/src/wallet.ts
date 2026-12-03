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
	type SuiSignTransactionMethod,
	type Wallet,
	type WalletAccount,
	type WalletIcon,
} from '@mysten/wallet-standard';
import { WebCryptoSigner } from '@mysten/webcrypto-signer';
import { utf8ToBytes } from '@noble/hashes/utils.js';
import { createStore, del, get, set, type UseStore } from 'idb-keyval';
import { NAMESPACE } from './constants.js';
import { PasskeyWalletMismatchError } from './errors.js';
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

/** Public data kept in `localStorage`. The private key is only in IndexedDB, non-extractable. */
type StoredWallet = {
	publicKey: string;
	credentialId: string;
	connected: boolean;
};

/** Unlocked key kept in IndexedDB. `privateKey` is a non-extractable CryptoKey. */
type SavedKey = {
	privateKey: CryptoKey;
	publicKey: Uint8Array<ArrayBuffer>;
	expiresAt: number;
};

/** Key ready to sign until `expiresAt`. */
type Unlocked = { signer: WebCryptoSigner; expiresAt: number };

/** The wallet last used in this browser, connected or not. */
type KnownWallet = {
	address: string;
	publicKey: Secp256r1PublicKey;
	credentialId: Uint8Array;
};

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

/** Options of `PasskeyWallet.create()`. */
export type CreatePasskeyWalletOptions = {
	/**
	 * Name of the new passkey in the password manager, such as the user's email, so a user with
	 * several wallets can tell them apart. Defaults to `rpName`.
	 */
	label?: string;
};

/**
 * Wallet Standard wallet unlocked by a passkey.
 *
 * The wallet key is a secp256r1 key derived from the passkey with the WebAuthn PRF extension, so a
 * synced passkey opens the same wallet on every device. Once unlocked, the key is a non-extractable
 * WebCrypto key kept in IndexedDB for `sessionDurationMs`, so signatures and reloads need no
 * prompt. Disconnecting deletes it. `localStorage` holds only the public key and credential ID.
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
	#known: KnownWallet | null = null;
	#unlocked: Promise<Unlocked> | null = null;
	#accounts: Array<WalletAccount> = [];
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
		this.#accounts = this.#loadStorage();

		if (typeof window !== 'undefined') {
			// Follow connections and disconnections made in other tabs.
			const onStorage = (event: StorageEvent) => {
				if (event.key === this.#storageKey || event.key === null) {
					const address = this.#known?.address;
					this.#setAccounts(this.#loadStorage());
					if (this.#accounts.length === 0 || this.#known?.address !== address) {
						this.#unlocked = null;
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

	get accounts() {
		return this.#accounts;
	}

	/** Address of the passkey wallet last used in this browser, connected or not. */
	get knownAddress() {
		return this.#known?.address ?? null;
	}

	get features(): StandardConnectFeature &
		StandardDisconnectFeature &
		StandardEventsFeature &
		SuiSignTransactionFeature &
		SuiSignAndExecuteTransactionFeature &
		SuiSignPersonalMessageFeature {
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
		return { accounts: this.#accounts };
	}

	/**
	 * Opens the wallet of an existing passkey, such as one synced from another device, with a single
	 * passkey prompt, and connects it unlocked.
	 */
	async recover(): Promise<StandardConnectOutput> {
		await this.#connectSecret(await getPasskeySecret(this.#webauthn));
		return { accounts: this.#accounts };
	}

	#connect: StandardConnectMethod = async (input) => {
		if (input?.silent !== true && this.#accounts.length === 0) {
			// Never create a wallet implicitly: an unexpected new address would look like lost funds.
			if (this.#known == null) {
				await this.recover();
			} else {
				// Unlock now so the passkey prompt comes with the login, not in the middle of an action.
				const known = this.#known;
				await this.#getUnlocked(known);
				this.#connectKnown(known);
			}
		}

		return { accounts: this.#accounts };
	};

	#disconnect: StandardDisconnectMethod = async () => {
		this.#unlocked = null;
		if (this.#known != null) {
			this.#writeStorage(this.#known, false);
		}

		this.#setAccounts([]);
		await this.#deleteSavedKey();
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
		const bytes = await this.#build(await transaction.toJSON(), account.address, chain);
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
		const bytes = await this.#build(await transaction.toJSON(), account.address, chain);
		const signer = await this.#getSigner(account.address);
		const { signature } = await signer.signTransaction(bytes);
		const result = await this.#getClient(chain).core.executeTransaction({
			transaction: bytes,
			signatures: [signature],
			include: { effects: true },
		});
		const executed = result.Transaction ?? result.FailedTransaction;

		if (executed.effects.bcs == null) {
			throw new Error(`Transaction ${executed.digest} was executed but returned no effects.`);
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

	async #build(transactionJson: string, sender: string, chain: IdentifierString) {
		const transaction = Transaction.from(transactionJson);
		transaction.setSenderIfNotSet(sender);
		return transaction.build({ client: this.#getClient(chain) });
	}

	#getClient(chain: IdentifierString) {
		const client = this.#clients.find(({ network }) => `sui:${network}` === chain);
		if (client == null) {
			throw new Error(`Unsupported chain ${chain}. Use one of: ${this.chains.join(', ')}.`);
		}

		return client;
	}

	#assertConnected(address: string) {
		const known = this.#accounts.length > 0 ? this.#known : null;
		if (known?.address !== address) {
			throw new Error(`Account ${address} is not connected to the passkey wallet.`);
		}

		return known;
	}

	async #getSigner(address: string) {
		return this.#getUnlocked(this.#assertConnected(address));
	}

	/** Returns the unlocked key from memory or IndexedDB, or asks for the passkey once. */
	async #getUnlocked(known: KnownWallet): Promise<WebCryptoSigner> {
		const fresh = this.#unlocked == null;
		// Concurrent signatures share one passkey prompt.
		const unlocked = (this.#unlocked ??= this.#loadOrUnlock(known));
		let result: Unlocked;
		try {
			result = await unlocked;
		} catch (error) {
			if (this.#unlocked === unlocked) {
				this.#unlocked = null;
			}

			throw error;
		}

		// A key just unlocked always signs once, even with a tiny sessionDurationMs.
		if (fresh || result.expiresAt > Date.now()) {
			return result.signer;
		}

		// Expired while the page stayed open: ask for the passkey again.
		if (this.#unlocked === unlocked) {
			this.#unlocked = null;
		}

		return this.#getUnlocked(known);
	}

	async #loadOrUnlock(known: KnownWallet): Promise<Unlocked> {
		const saved = await this.#readSavedKey(known);
		if (saved != null) {
			return saved;
		}

		const secret = await getPasskeySecret(this.#webauthn, known.credentialId);
		const signer = await deriveSigner(secret.prfOutput);
		if (signer.toSuiAddress() !== known.address) {
			throw new PasskeyWalletMismatchError(
				'This passkey opens a different wallet than the connected one.',
			);
		}

		return this.#saveKey(signer);
	}

	async #connectSecret({ credentialId, prfOutput }: PasskeySecret) {
		const signer = await deriveSigner(prfOutput);
		const publicKey = signer.getPublicKey();
		this.#unlocked = Promise.resolve(await this.#saveKey(signer));
		this.#connectKnown({ address: publicKey.toSuiAddress(), publicKey, credentialId });
	}

	async #readSavedKey(known: KnownWallet): Promise<Unlocked | null> {
		if (this.#keyStore == null) {
			return null;
		}

		try {
			const saved = await get<SavedKey>(this.#storageKey, this.#keyStore);
			if (saved == null) {
				return null;
			}

			const signer = WebCryptoSigner.import(saved);
			if (saved.expiresAt > Date.now() && signer.toSuiAddress() === known.address) {
				return { signer, expiresAt: saved.expiresAt };
			}
		} catch {
			return null;
		}

		await this.#deleteSavedKey();
		return null;
	}

	/**
	 * Saves the key in IndexedDB and returns it with its expiry. A memory-only key lasts until
	 * reload.
	 */
	async #saveKey(signer: WebCryptoSigner): Promise<Unlocked> {
		if (this.#keyStore == null) {
			return { signer, expiresAt: Infinity };
		}

		const expiresAt = Date.now() + this.#sessionDurationMs;
		try {
			await set(
				this.#storageKey,
				{ ...signer.export(), expiresAt } satisfies SavedKey,
				this.#keyStore,
			);
		} catch {
			// IndexedDB is blocked: the key stays in memory until it expires or the page reloads.
		}

		return { signer, expiresAt };
	}

	async #deleteSavedKey() {
		if (this.#keyStore == null) {
			return;
		}

		try {
			await del(this.#storageKey, this.#keyStore);
		} catch {
			// Nothing to delete when IndexedDB is blocked.
		}
	}

	#connectKnown(known: KnownWallet) {
		this.#known = known;
		this.#writeStorage(known, true);
		this.#setAccounts([this.#createAccount(known)]);
	}

	#setAccounts(accounts: Array<WalletAccount>) {
		this.#accounts = accounts;
		this.#events.emit('change', { accounts });
	}

	#createAccount({ address, publicKey }: KnownWallet): WalletAccount {
		return {
			address,
			publicKey: publicKey.toRawBytes(),
			chains: this.chains,
			features: [SuiSignTransaction, SuiSignAndExecuteTransaction, SuiSignPersonalMessage],
		};
	}

	/** Loads the known wallet from storage and returns its accounts if it is connected. */
	#loadStorage() {
		const stored = this.#readStorage();
		this.#known = stored?.known ?? null;
		return stored?.connected === true ? [this.#createAccount(stored.known)] : [];
	}

	#readStorage() {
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
			const known: KnownWallet = {
				address: publicKey.toSuiAddress(),
				publicKey,
				credentialId: fromBase64(stored.credentialId),
			};
			return { known, connected: 'connected' in stored && stored.connected === true };
		} catch {
			return null;
		}
	}

	#writeStorage({ publicKey, credentialId }: KnownWallet, connected: boolean) {
		const stored: StoredWallet = {
			publicKey: publicKey.toBase64(),
			credentialId: toBase64(credentialId),
			connected,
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
