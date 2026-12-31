// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs } from '@mysten/sui/bcs';
import type { ClientWithCoreApi, SuiClientTypes } from '@mysten/sui/client';
import { messageWithIntent, type PublicKey } from '@mysten/sui/cryptography';
import { findCommonPublicKey, PasskeyKeypair } from '@mysten/sui/keypairs/passkey';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, normalizeSuiAddress, toBase64 } from '@mysten/sui/utils';
import { type Emitter, mitt } from '@mysten/utils';
import {
	type IdentifierString,
	ReadonlyWalletAccount,
	StandardConnect,
	type StandardConnectFeature,
	type StandardConnectMethod,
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
import { blake2b } from '@noble/hashes/blake2.js';
import { utf8ToBytes } from '@noble/hashes/utils.js';
import { NAMESPACE } from '../constants.js';
import { PasskeyNotConnectedError } from '../errors.js';
import {
	randomChallenge,
	replayFirstAssertion,
	type WebAuthnOptions,
	WebAuthnProvider,
} from '../provider.js';
import {
	PasskeyWalletCreate,
	type PasskeyWalletCreateFeature,
	type PasskeyWalletCreateMethod,
	type PasskeyWalletCreateOutput,
} from './features.js';
import { toWalletState } from './state.js';
import type {
	PasskeyCandidate,
	PasskeyConnectSignature,
	PasskeyWalletOptions,
	StoredState,
	WalletEventsMap,
	WalletState,
} from './types.js';

/** A candidate with the public key it was recovered as. */
type SignedCandidate = PasskeyCandidate & { publicKey: PublicKey };

const STORAGE_KEY_PREFIX = `${NAMESPACE}:`;

const DEFAULT_PROMPT_TIMEOUT_MS = 60_000;

const ICON_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="6 6 180 180"><defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="#afbdce"/><stop offset="1" stop-color="#7d88a1"/></linearGradient><g id="k"><path fill-rule="evenodd" d="M116.5 91a19.5 19.5 0 1 0 39 0 19.5 19.5 0 1 0-39 0zm13.5-6a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0z"/><path d="M130.5 104h11.5v8l8 10-8 8v3l5 5.5v1.5l-4 4-6.5 7h-.5l-5.5-6.5z"/></g><mask id="m"><rect x="6" y="6" width="180" height="180" fill="#fff"/><use href="#k" stroke="#000" stroke-width="22" stroke-linejoin="round"/></mask></defs><rect x="6" y="6" width="180" height="180" rx="40" fill="url(#g)"/><g fill="#fff" stroke="#fff"><circle cx="82.5" cy="66.5" r="23.5" stroke="none"/><path mask="url(#m)" stroke="none" d="M35 137c0-21 21-36 47.5-36S130 116 130 137v2a4 4 0 0 1-4 4H39a4 4 0 0 1-4-4z"/><use href="#k" stroke-width="1.5" stroke-linejoin="round"/></g></svg>';

const ICON: WalletIcon = `data:image/svg+xml;base64,${toBase64(utf8ToBytes(ICON_SVG))}`;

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
	readonly #onConnect: PasskeyWalletOptions['onConnect'];
	readonly #rememberOnDisconnect: boolean;
	readonly #name: string;
	readonly #icon: WalletIcon;
	readonly #storageKey: string;
	#state: WalletState | null = null;
	#promptQueue: Promise<unknown> = Promise.resolve();
	#creating: Promise<PasskeyWalletCreateOutput> | null = null;
	#connecting: Promise<void> | null = null;
	#accounts: Array<ReadonlyWalletAccount> = [];
	#removeStorageListener: (() => void) | null = null;

	constructor({
		clients,
		webauthn: { rpName, rpId = location.hostname, promptTimeoutMs = DEFAULT_PROMPT_TIMEOUT_MS },
		onConnect,
		rememberOnDisconnect = false,
		wallet: { name = 'Sign in with Passkey', icon = ICON } = {},
	}: PasskeyWalletOptions) {
		if (clients.length === 0) {
			throw new RangeError('At least one Sui client is required.');
		}

		if (!Number.isFinite(promptTimeoutMs) || promptTimeoutMs <= 0) {
			throw new RangeError('promptTimeoutMs must be a finite number of milliseconds, more than 0.');
		}

		this.#clients = clients;
		this.#webauthn = { rpId, rpName, timeoutMs: promptTimeoutMs };
		this.#onConnect = onConnect;
		this.#rememberOnDisconnect = rememberOnDisconnect;
		this.#name = name;
		this.#icon = icon;
		this.#storageKey = `${STORAGE_KEY_PREFIX}${rpId}`;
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

	get name(): string {
		return this.#name;
	}

	get icon(): WalletIcon {
		return this.#icon;
	}

	get chains(): Array<`sui:${SuiClientTypes.Network}`> {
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
	dispose(): void {
		this.#removeStorageListener?.();
		this.#removeStorageListener = null;
	}

	/**
	 * Creates a new passkey, which gives a new address, and connects it. One prompt. Overlapping
	 * calls share it, so a double click does not leave a second passkey behind.
	 */
	#create: PasskeyWalletCreateMethod = async ({ label } = {}) => {
		this.#creating ??= this.#queuePrompt(async () => {
			const provider = new WebAuthnProvider({ options: this.#webauthn, label });
			const signer = await PasskeyKeypair.getPasskeyInstance(provider);
			// Set before the next prompt, which checks the connected wallet.
			this.#setState(
				toWalletState({
					publicKey: signer.getPublicKey().toRawBytes(),
					credentialId: provider.credentialId,
				}),
			);
			return { accounts: this.accounts, credentialId: toBase64(provider.credentialId) };
		}).finally(() => {
			this.#creating = null;
		});
		return this.#creating;
	};

	#connect: StandardConnectMethod = async (input) => {
		if (input?.silent !== true && this.#state == null) {
			this.#connecting ??= this.#open().finally(() => {
				this.#connecting = null;
			});
			await this.#connecting;
		}

		return { accounts: this.accounts };
	};

	/**
	 * Opens the wallet of any passkey of the relying party, such as one synced from another device.
	 * Never creates one implicitly: an unexpected new address would look like lost funds.
	 */
	async #open(): Promise<void> {
		// A creation already waiting for its prompt may connect a wallet.
		await this.#promptQueue;
		if (this.#state == null) {
			const remembered = this.#rememberOnDisconnect ? this.#readStoredState() : null;
			this.#setState(remembered?.state ?? (await this.#recover()));
		}
	}

	// Forgets the wallet on this browser, so the next user of a shared browser cannot see
	// which address was used, unless `rememberOnDisconnect` keeps it for the next connect.
	#disconnect: StandardDisconnectMethod = () => {
		const state = this.#state;
		this.#state = null;
		try {
			if (!this.#rememberOnDisconnect) {
				localStorage.removeItem(this.#storageKey);
			} else if (state != null) {
				this.#writeStoredState({ state, disconnected: true });
			}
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
		const bytes = await this.#buildTransaction({
			transaction,
			sender: account.address,
			client: this.#getClient(chain),
		});
		return this.#sign({
			address: account.address,
			signal,
			sign: (signer) => signer.signTransaction(bytes),
		});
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
		const bytes = await this.#buildTransaction({ transaction, sender: account.address, client });
		const { signature } = await this.#sign({
			address: account.address,
			signal,
			sign: (signer) => signer.signTransaction(bytes),
		});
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
		this.#sign({ address: account.address, sign: (signer) => signer.signPersonalMessage(message) });

	async #buildTransaction({
		transaction,
		sender,
		client,
	}: {
		transaction: SuiSignTransactionInput['transaction'];
		sender: string;
		client: ClientWithCoreApi;
	}): Promise<Uint8Array<ArrayBuffer>> {
		const parsedTransaction = Transaction.from(await transaction.toJSON());
		parsedTransaction.setSenderIfNotSet(sender);
		return parsedTransaction.build({ client });
	}

	#getClient(chain: IdentifierString): ClientWithCoreApi {
		const client = this.#clients.find(({ network }) => `sui:${network}` === chain);
		if (client == null) {
			throw new RangeError(`Unsupported chain ${chain}. Use one of: ${this.chains.join(', ')}.`);
		}

		return client;
	}

	#assertConnected(address: string): WalletState {
		if (this.#state?.address !== address) {
			throw new PasskeyNotConnectedError(
				`Account ${address} is not connected to the passkey wallet.`,
			);
		}

		return this.#state;
	}

	/**
	 * Runs `prompt` once the earlier ones settled, because a browser shows one passkey prompt at a
	 * time. `prompt` must not run app code: a signature requested there would wait for itself.
	 */
	#queuePrompt<T>(prompt: () => Promise<T>): Promise<T> {
		const result = this.#promptQueue.then(prompt);
		this.#promptQueue = result.then(
			() => null,
			() => null,
		);
		return result;
	}

	/**
	 * Signs with the passkey of the connected wallet: every signature asks for it, and one prompt
	 * must never approve two signatures.
	 */
	async #sign<T>({
		address,
		signal,
		sign,
	}: {
		address: string;
		signal?: AbortSignal | undefined;
		sign: (signer: PasskeyKeypair) => Promise<T>;
	}): Promise<T> {
		this.#assertConnected(address);
		return this.#queuePrompt(async () => {
			// The dApp may have aborted or disconnected while this signature waited.
			signal?.throwIfAborted();
			const { publicKey, credentialId } = this.#assertConnected(address);
			return sign(
				new PasskeyKeypair(
					publicKey.toRawBytes(),
					new WebAuthnProvider({ options: this.#webauthn, credentialId }),
					credentialId,
				),
			);
		});
	}

	/**
	 * Finds the public key of a passkey the user picks. One signature leaves up to four candidate
	 * keys: `onConnect` may pick the right one, otherwise a second signature with the same passkey
	 * identifies it.
	 */
	async #recover(): Promise<WalletState> {
		const provider = new WebAuthnProvider({ options: this.#webauthn });
		// An object, so TypeScript sees the assignment made inside `sign`.
		const prompt: { signing: Promise<Array<SignedCandidate>> | null } = { signing: null };
		const sign = async (message: Uint8Array): Promise<PasskeyConnectSignature> => {
			// Set before the prompt, so two calls at once cannot both prompt.
			if (prompt.signing != null) {
				throw new Error('onConnect can sign only once: each signature is a passkey prompt.');
			}

			prompt.signing = this.#queuePrompt(() => this.#signAndRecover({ provider, message }));
			const signed = await prompt.signing;
			return {
				credentialId: toBase64(provider.credentialId),
				candidates: signed.map(({ address, signature }) => ({ address, signature })),
			};
		};
		const found = await this.#onConnect?.(sign);
		const signed = (await prompt.signing)?.map(({ publicKey }) => publicKey);
		const findKnown = (candidates: Array<PublicKey>) =>
			candidates.find(
				(candidate) =>
					typeof found === 'string' && candidate.toSuiAddress() === normalizeSuiAddress(found),
			);
		const toState = (publicKey: PublicKey) =>
			toWalletState({ publicKey: publicKey.toRawBytes(), credentialId: provider.credentialId });
		const known = findKnown(signed ?? []);
		if (known != null) {
			return toState(known);
		}

		return this.#queuePrompt(async () => {
			// A creation may have connected a wallet before the user was asked to pick a passkey.
			if (signed == null && this.#state != null) {
				return this.#state;
			}

			const candidates =
				signed ?? (await PasskeyKeypair.signAndRecover(provider, randomChallenge()));
			return toState(
				findKnown(candidates) ??
					findCommonPublicKey(
						candidates,
						await PasskeyKeypair.signAndRecover(provider, randomChallenge()),
					),
			);
		});
	}

	/**
	 * Signs `message` as a personal message with one passkey prompt, and serializes that signature
	 * for each candidate public key it leaves.
	 */
	async #signAndRecover({
		provider,
		message,
	}: {
		provider: WebAuthnProvider;
		message: Uint8Array;
	}): Promise<Array<SignedCandidate>> {
		const bytes = bcs.byteVector().serialize(message).toBytes();
		const digest = blake2b(messageWithIntent('PersonalMessage', bytes), { dkLen: 32 });
		const replay = replayFirstAssertion(provider);
		const candidates = await PasskeyKeypair.signAndRecover(replay, digest);
		return Promise.all(
			candidates.map(async (publicKey) => ({
				publicKey,
				address: publicKey.toSuiAddress(),
				signature: (
					await new PasskeyKeypair(publicKey.toRawBytes(), replay).signPersonalMessage(message)
				).signature,
			})),
		);
	}

	#setState(state: WalletState): void {
		this.#state = state;
		this.#writeStoredState({ state });
		this.#setAccounts([this.#createAccount(state)]);
	}

	#setAccounts(accounts: Array<ReadonlyWalletAccount>): void {
		this.#accounts = accounts;
		this.#events.emit('change', { accounts: this.accounts });
	}

	#createAccount({ address, publicKey }: WalletState): ReadonlyWalletAccount {
		return new ReadonlyWalletAccount({
			address,
			chains: this.chains,
			icon: this.icon,
			features: [SuiSignPersonalMessage, SuiSignTransaction, SuiSignAndExecuteTransaction],
			publicKey: publicKey.toRawBytes(),
		});
	}

	/** Loads the connected wallet from storage and returns its accounts. A disconnected one has none. */
	#loadState(): Array<ReadonlyWalletAccount> {
		const stored = this.#readStoredState();
		this.#state = stored?.disconnected === false ? stored.state : null;
		return this.#state == null ? [] : [this.#createAccount(this.#state)];
	}

	/** The stored wallet, and whether a disconnect kept it for `rememberOnDisconnect`. */
	#readStoredState(): { state: WalletState; disconnected: boolean } | null {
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
			return {
				state: toWalletState({
					publicKey: fromBase64(stored.publicKey),
					credentialId: fromBase64(stored.credentialId),
				}),
				disconnected: 'disconnected' in stored && stored.disconnected === true,
			};
		} catch {
			return null;
		}
	}

	#writeStoredState({
		state: { publicKey, credentialId },
		disconnected = false,
	}: {
		state: WalletState;
		disconnected?: boolean;
	}): void {
		const stored: StoredState = {
			publicKey: publicKey.toBase64(),
			credentialId: toBase64(credentialId),
			...(disconnected && { disconnected: true }),
		};

		try {
			localStorage.setItem(this.#storageKey, JSON.stringify(stored));
		} catch {
			// Storage is blocked or full: the wallet stays connected in memory until the page reloads.
		}
	}
}
