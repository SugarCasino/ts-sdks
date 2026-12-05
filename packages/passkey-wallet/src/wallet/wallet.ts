// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';
import { toBase64 } from '@mysten/sui/utils';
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
import { DappPostMessageChannel } from '@mysten/window-wallet-core';
import { NAMESPACE } from '../constants.js';
import { PasskeyWalletPopupBlockedError } from '../errors.js';
import {
	FRAME_SOURCE,
	type FrameRequest,
	type FrameResponse,
	type FrameSignRequest,
	isFrameResponse,
	type PopupRequestOptions,
} from '../host/protocol.js';
import { ICON } from '../icon.js';
import { type Connection, parseConnection } from './connection.js';
import {
	PasskeyWalletCreate,
	type PasskeyWalletCreateFeature,
	type PasskeyWalletCreateMethod,
} from './features.js';
import { openWalletWindow, withCancellation } from './popup.js';
import type { PasskeyWalletOptions, WalletEventsMap } from './types.js';

/** How long the hidden frame may take to answer before the popup opens instead. */
const FRAME_TIMEOUT_MS = 10_000;

type SignPayload =
	| { type: 'sign-transaction'; bytes: string }
	| { type: 'sign-personal-message'; message: string };

/**
 * Wallet Standard wallet whose passkey and key stay on a separate wallet origin. A hidden frame of
 * that origin signs what its policy allows during a session. Anything else opens a popup where the
 * user reviews the request and unlocks with the passkey. The dApp never holds the key, so a script
 * injected into it can ask for signatures but cannot take the key. Browser only.
 */
export class PasskeyWallet implements Wallet {
	readonly #events: Emitter<WalletEventsMap> = mitt();
	readonly #clients: Array<ClientWithCoreApi>;
	readonly #hostUrl: string;
	readonly #hostOrigin: string;
	readonly #hostPathname: string;
	readonly #appName: string;
	readonly #appIcon: WalletIcon | null;
	readonly #name: string;
	readonly #icon: WalletIcon;
	readonly #storageKey: string;
	readonly #pending = new Map<string, (response: FrameResponse) => void>();
	#connection: Connection | null;
	#frame: Promise<HTMLIFrameElement> | null = null;

	constructor({
		clients,
		host: { url, appName = location.hostname, appIcon },
		wallet: { name = 'Passkey', icon = ICON } = {},
	}: PasskeyWalletOptions) {
		if (clients.length === 0) {
			throw new Error('At least one Sui client is required.');
		}

		const hostUrl = URL.parse(url);
		if (hostUrl == null) {
			throw new Error(`host.url ${url} is not a URL.`);
		}

		if (hostUrl.origin === location.origin) {
			throw new Error(
				'host.url must be on another origin than the dApp, so the dApp never holds the key.',
			);
		}

		this.#clients = clients;
		this.#hostUrl = hostUrl.href.split('#')[0]!;
		this.#hostOrigin = hostUrl.origin;
		this.#hostPathname = `${hostUrl.pathname.slice(1)}${hostUrl.search}`;
		this.#appName = appName;
		this.#appIcon = appIcon ?? null;
		this.#name = name;
		this.#icon = icon;
		this.#storageKey = `${NAMESPACE}:v1:host:${hostUrl.origin}`;
		this.#connection = this.#readConnection();
		window.addEventListener('message', this.#onMessage);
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
		if (this.#connection == null) {
			return [];
		}

		const account = new ReadonlyWalletAccount({
			address: this.#connection.address,
			chains: this.chains,
			icon: this.icon,
			features: [SuiSignPersonalMessage, SuiSignTransaction, SuiSignAndExecuteTransaction],
			publicKey: this.#connection.publicKey.toRawBytes(),
		});
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Same shape: only `label?: string` differs under exactOptionalPropertyTypes.
		return [account] as ReadonlyArray<WalletAccount>;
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

	/** Stops listening and removes the hidden frame. `registerPasskeyWallet()` calls it on unregister. */
	dispose() {
		window.removeEventListener('message', this.#onMessage);
		void this.#frame?.then((frame) => {
			frame.remove();
		});
		this.#frame = null;
	}

	/** Creates a new passkey in the wallet popup, which gives a new address, and connects it. */
	#create: PasskeyWalletCreateMethod = async ({ label } = {}) => {
		await this.#connectInPopup({ create: true, ...(label != null && { label }) });
		return { accounts: this.accounts };
	};

	#connect: StandardConnectMethod = async (input) => {
		if (input?.silent !== true && this.#connection == null) {
			await this.#connectInPopup();
		}

		return { accounts: this.accounts };
	};

	#disconnect: StandardDisconnectMethod = async () => {
		this.#connection = null;
		try {
			localStorage.removeItem(this.#storageKey);
		} catch {
			// Storage is blocked: nothing was saved.
		}

		this.#emitChange();
		// Also ends the session on the wallet origin, for the next user of a shared browser.
		const frame = await this.#getFrame().catch(() => null);
		frame?.contentWindow?.postMessage(
			{ source: FRAME_SOURCE, id: crypto.randomUUID(), type: 'disconnect' } satisfies FrameRequest,
			this.#hostOrigin,
		);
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
		const bytes = await this.#buildTransaction(
			transaction,
			account.address,
			this.#getClient(chain),
		);
		return this.#sign(account.address, chain, { type: 'sign-transaction', bytes: toBase64(bytes) });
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
		const bytes = await this.#buildTransaction(transaction, account.address, client);
		const { signature } = await this.#sign(account.address, chain, {
			type: 'sign-transaction',
			bytes: toBase64(bytes),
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

	#signPersonalMessage: SuiSignPersonalMessageMethod = async ({ message, account, chain }) => {
		this.#assertConnected(account.address);
		return this.#sign(account.address, chain ?? this.chains[0]!, {
			type: 'sign-personal-message',
			message: toBase64(message),
		});
	};

	/** Asks the hidden frame first, then the popup when the frame needs the user's approval. */
	async #sign(address: string, chain: IdentifierString, payload: SignPayload) {
		const { session } = this.#assertConnected(address);
		const request = { ...payload, address, chain, session } satisfies FrameSignRequest;
		const response = await this.#askFrame(request).catch(() => null);
		if (response?.ok === true) {
			return { bytes: response.bytes, signature: response.signature };
		}

		const channel = this.#openPopup();
		const { bytes, signature } = await withCancellation<{ bytes: string; signature: string }>(
			request.type === 'sign-transaction'
				? channel.send({
						type: 'sign-transaction',
						transaction: request.bytes,
						address,
						chain,
						session,
					})
				: channel.send({
						type: 'sign-personal-message',
						message: request.message,
						address,
						chain,
						session,
					}),
		);
		return { bytes, signature };
	}

	async #connectInPopup(options?: PopupRequestOptions) {
		const { session } = await withCancellation(this.#openPopup(options).send({ type: 'connect' }));
		const connection = parseConnection(session);
		if (connection == null) {
			throw new Error('The wallet answered with an invalid connection.');
		}

		this.#connection = connection;
		try {
			localStorage.setItem(this.#storageKey, session);
		} catch {
			// Storage is blocked or full: connected until the page reloads.
		}

		this.#emitChange();
	}

	/** Opens the wallet popup. Call it from a click: browsers block popups opened otherwise. */
	#openPopup(options?: PopupRequestOptions) {
		const extraRequestOptions = {
			...(this.#appIcon != null && { appIcon: this.#appIcon }),
			...options,
		};
		try {
			return new DappPostMessageChannel({
				// A small window, like an extension popup, instead of the full tab Mysten opens by default.
				popupWindow: openWalletWindow(),
				appName: this.#appName,
				hostOrigin: this.#hostOrigin,
				hostPathname: this.#hostPathname,
				...(Object.keys(extraRequestOptions).length > 0 && { extraRequestOptions }),
			});
		} catch (error) {
			throw new PasskeyWalletPopupBlockedError(
				'The browser blocked the wallet window. Allow popups for this site or try again.',
				{ cause: error },
			);
		}
	}

	async #askFrame(request: FrameSignRequest): Promise<FrameResponse> {
		const frame = await this.#getFrame();
		const id = crypto.randomUUID();
		return new Promise<FrameResponse>((resolve, reject) => {
			const timeout = setTimeout(() => {
				this.#pending.delete(id);
				reject(new Error('The wallet frame did not answer.'));
			}, FRAME_TIMEOUT_MS);
			this.#pending.set(id, (response) => {
				clearTimeout(timeout);
				this.#pending.delete(id);
				resolve(response);
			});
			frame.contentWindow?.postMessage(
				{ source: FRAME_SOURCE, id, ...request } satisfies FrameRequest,
				this.#hostOrigin,
			);
		});
	}

	#getFrame() {
		this.#frame ??= new Promise<HTMLIFrameElement>((resolve, reject) => {
			const frame = document.createElement('iframe');
			frame.src = this.#hostUrl;
			frame.hidden = true;
			frame.setAttribute('aria-hidden', 'true');
			frame.addEventListener(
				'load',
				() => {
					resolve(frame);
				},
				{ once: true },
			);
			frame.addEventListener(
				'error',
				() => {
					reject(new Error('The wallet frame did not load.'));
				},
				{
					once: true,
				},
			);
			document.body.append(frame);
		});
		return this.#frame;
	}

	#onMessage = (event: MessageEvent) => {
		if (event.origin !== this.#hostOrigin || !isFrameResponse(event.data)) {
			return;
		}

		this.#pending.get(event.data.id)?.(event.data);
	};

	async #buildTransaction(
		transaction: SuiSignTransactionInput['transaction'],
		sender: string,
		client: ClientWithCoreApi,
	) {
		const parsedTransaction = Transaction.from(await transaction.toJSON());
		parsedTransaction.setSenderIfNotSet(sender);
		return parsedTransaction.build({ client });
	}

	#getClient(chain: IdentifierString) {
		const client = this.#clients.find(({ network }) => `sui:${network}` === chain);
		if (client == null) {
			throw new Error(`Unsupported chain ${chain}. Use one of: ${this.chains.join(', ')}.`);
		}

		return client;
	}

	#assertConnected(address: string) {
		if (this.#connection?.address !== address) {
			throw new Error(`Account ${address} is not connected to the passkey wallet.`);
		}

		return this.#connection;
	}

	#readConnection() {
		try {
			const session = localStorage.getItem(this.#storageKey);
			return session == null ? null : parseConnection(session);
		} catch {
			return null;
		}
	}

	#emitChange() {
		this.#events.emit('change', { accounts: this.accounts });
	}
}
