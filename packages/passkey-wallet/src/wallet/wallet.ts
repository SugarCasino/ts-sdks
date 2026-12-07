// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import {
	findCommonPublicKey,
	PasskeyKeypair,
	PasskeyPublicKey,
} from '@mysten/sui/keypairs/passkey';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, normalizeSuiAddress, toBase64 } from '@mysten/sui/utils';
import { type Emitter, mitt } from '@mysten/utils';
import {
	type IdentifierString,
	ReadonlyWalletAccount,
	StandardConnect,
	type StandardConnectFeature,
	StandardDisconnect,
	type StandardDisconnectFeature,
	type StandardDisconnectMethod,
	StandardEvents,
	type StandardEventsFeature,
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
import { NAMESPACE } from '../constants.js';
import { type WebAuthnOptions, WebAuthnProvider } from '../provider.js';
import {
	type PasskeyConnectInput,
	PasskeyWalletCreate,
	type PasskeyWalletCreateFeature,
	type PasskeyWalletCreateMethod,
} from './features.js';
import type { PasskeyWalletOptions, StoredState, WalletEventsMap, WalletState } from './types.js';

const STORAGE_KEY_PREFIX = `${NAMESPACE}:v2:`;

/** Wallets of 0.1.0-beta.0, derived with the PRF extension, which this version cannot open. */
const LEGACY_STORAGE_KEY_PREFIX = `${NAMESPACE}:v1:`;

const DEFAULT_PROMPT_TIMEOUT_MS = 60_000;

const ICON_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="6 6 180 180"><defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="#afbdce"/><stop offset="1" stop-color="#7d88a1"/></linearGradient><g id="k"><path fill-rule="evenodd" d="M116.5 91a19.5 19.5 0 1 0 39 0 19.5 19.5 0 1 0-39 0zm13.5-6a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0z"/><path d="M130.5 104h11.5v8l8 10-8 8v3l5 5.5v1.5l-4 4-6.5 7h-.5l-5.5-6.5z"/></g><mask id="m"><rect x="6" y="6" width="180" height="180" fill="#fff"/><use href="#k" stroke="#000" stroke-width="22" stroke-linejoin="round"/></mask></defs><rect x="6" y="6" width="180" height="180" rx="40" fill="url(#g)"/><g fill="#fff" stroke="#fff"><circle cx="82.5" cy="66.5" r="23.5" stroke="none"/><path mask="url(#m)" stroke="none" d="M35 137c0-21 21-36 47.5-36S130 116 130 137v2a4 4 0 0 1-4 4H39a4 4 0 0 1-4-4z"/><use href="#k" stroke-width="1.5" stroke-linejoin="round"/></g></svg>';

const ICON: WalletIcon = `data:image/svg+xml;base64,${toBase64(new TextEncoder().encode(ICON_SVG))}`;

/**
 * Wallet Standard wallet whose account is a native Sui passkey (SIP-9).
 *
 * The passkey itself signs: every signature asks for it, and no key ever exists in the page. A
 * synced passkey opens the same wallet on every device. `localStorage` holds only the public key
 * and credential ID. Disconnecting deletes them. Browser only.
 */
export class PasskeyWallet implements Wallet {
	readonly #events: Emitter<WalletEventsMap> = mitt();
	readonly #clients: Array<ClientWithCoreApi>;
	readonly #webauthn: WebAuthnOptions;
	readonly #name: string;
	readonly #icon: WalletIcon;
	readonly #storageKey: string;
	#state: WalletState | null = null;
	#promptQueue: Promise<unknown> = Promise.resolve();
	#accounts: Array<ReadonlyWalletAccount> = [];
	#removeStorageListener: (() => void) | null = null;

	constructor({
		clients,
		webauthn: { rpName, rpId = location.hostname, promptTimeoutMs = DEFAULT_PROMPT_TIMEOUT_MS },
		wallet: { name = 'Passkey', icon = ICON } = {},
	}: PasskeyWalletOptions) {
		if (clients.length === 0) {
			throw new Error('At least one Sui client is required.');
		}

		if (!Number.isFinite(promptTimeoutMs) || promptTimeoutMs <= 0) {
			throw new Error('promptTimeoutMs must be a finite number of milliseconds, more than 0.');
		}

		this.#clients = clients;
		this.#webauthn = { rpId, rpName, timeoutMs: promptTimeoutMs };
		this.#name = name;
		this.#icon = icon;
		this.#storageKey = `${STORAGE_KEY_PREFIX}${rpId}`;
		forgetLegacyWallet(rpId);
		this.#accounts = this.#loadState();

		if (typeof window !== 'undefined') {
			// Follow connections and disconnections made in other tabs.
			const onStorage = (event: StorageEvent) => {
				if (event.key === this.#storageKey || event.key === null) {
					this.#setAccounts(this.#loadState());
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
		PasskeyWalletCreateFeature {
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
			[PasskeyWalletCreate]: { version: '1.0.0', create: this.#create },
		};
	}

	/** Stops following other tabs. `registerPasskeyWallet()` calls it on unregister. */
	dispose() {
		this.#removeStorageListener?.();
		this.#removeStorageListener = null;
	}

	/** Creates a new passkey, which gives a new address, and connects it. One prompt. */
	#create: PasskeyWalletCreateMethod = async ({ label } = {}) => {
		const provider = new WebAuthnProvider(this.#webauthn, { label });
		const signer = await PasskeyKeypair.getPasskeyInstance(provider);
		this.#setState(toState(signer.getPublicKey().toRawBytes(), provider.credentialId!));
		return { accounts: this.accounts };
	};

	#connect = async (input?: PasskeyConnectInput) => {
		// Opens the wallet of any passkey of the relying party, such as one synced from another
		// device. Never create one implicitly: an unexpected new address would look like lost funds.
		if (input?.silent !== true && this.#state == null) {
			this.#setState(await this.#recover(input?.findAddress));
		}

		return { accounts: this.accounts };
	};

	// Forgets the wallet on this browser, so the next user of a shared browser cannot see
	// which address was used.
	#disconnect: StandardDisconnectMethod = () => {
		this.#state = null;
		try {
			localStorage.removeItem(this.#storageKey);
		} catch {
			// Storage is blocked: nothing was saved.
		}

		this.#setAccounts([]);
		return Promise.resolve();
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
		return this.#sign(account.address, signal, async (signer) => signer.signTransaction(bytes));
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
		const { bytes } = await this.#buildTransaction(transaction, account.address, client);
		const { signature } = await this.#sign(account.address, signal, async (signer) =>
			signer.signTransaction(bytes),
		);
		const result = await client.core.executeTransaction({
			transaction: bytes,
			signatures: [signature],
			include: { transaction: true, effects: true },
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

	#signPersonalMessage: SuiSignPersonalMessageMethod = async ({ message, account }) =>
		this.#sign(account.address, undefined, async (signer) => signer.signPersonalMessage(message));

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

	/**
	 * Signs with the passkey of the connected wallet: every signature asks for it. Signatures wait
	 * their turn, because a browser shows one passkey prompt at a time and one prompt must never
	 * approve two signatures.
	 */
	async #sign<T>(
		address: string,
		signal: AbortSignal | undefined,
		sign: (signer: PasskeyKeypair) => Promise<T>,
	): Promise<T> {
		this.#assertConnected(address);
		const result = this.#promptQueue.then(async () => {
			// The dApp may have aborted or disconnected while this signature waited.
			signal?.throwIfAborted();
			const { publicKey, credentialId } = this.#assertConnected(address);
			return sign(
				new PasskeyKeypair(
					publicKey.toRawBytes(),
					new WebAuthnProvider(this.#webauthn, { credentialId }),
					credentialId,
				),
			);
		});
		this.#promptQueue = result.then(
			() => null,
			() => null,
		);
		return result;
	}

	/**
	 * Finds the public key of a passkey the user picks. One signature leaves up to four candidate
	 * keys: `findAddress` may pick the right one, otherwise a second signature with the same passkey
	 * identifies it.
	 */
	async #recover(findAddress: PasskeyConnectInput['findAddress']): Promise<WalletState> {
		const provider = new WebAuthnProvider(this.#webauthn);
		const candidates = await PasskeyKeypair.signAndRecover(provider, challenge());
		const found =
			typeof findAddress === 'function'
				? await findAddress(candidates.map((candidate) => candidate.toSuiAddress()))
				: null;
		const publicKey =
			candidates.find(
				(candidate) =>
					typeof found === 'string' && candidate.toSuiAddress() === normalizeSuiAddress(found),
			) ??
			findCommonPublicKey(candidates, await PasskeyKeypair.signAndRecover(provider, challenge()));

		return toState(publicKey.toRawBytes(), provider.credentialId!);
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
			return toState(fromBase64(stored.publicKey), fromBase64(stored.credentialId));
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

function toState(publicKey: Uint8Array, credentialId: Uint8Array): WalletState {
	const passkeyPublicKey = new PasskeyPublicKey(publicKey);
	return { address: passkeyPublicKey.toSuiAddress(), publicKey: passkeyPublicKey, credentialId };
}

/** A random WebAuthn challenge: recovery signatures are only checked locally. */
function challenge() {
	return crypto.getRandomValues(new Uint8Array(32));
}

/**
 * Removes what 0.1.0-beta.0 kept for its PRF-derived wallet: the public record and the IndexedDB
 * database that held its unlocked key. That wallet has another address, which the same passkey
 * still opens with 0.1.0-beta.0.
 */
function forgetLegacyWallet(rpId: string) {
	try {
		localStorage.removeItem(`${LEGACY_STORAGE_KEY_PREFIX}${rpId}`);
		indexedDB.deleteDatabase(NAMESPACE);
	} catch {
		// Storage is blocked or absent: nothing was kept.
	}
}
