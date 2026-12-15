// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import type { PasskeyPublicKey } from '@mysten/sui/keypairs/passkey';
import type { StandardEventsListeners, WalletIcon } from '@mysten/wallet-standard';

export type WalletEventsMap = {
	[E in keyof StandardEventsListeners]: Parameters<StandardEventsListeners[E]>[0];
};

/** Public data of the connected wallet. */
export type WalletState = {
	address: string;
	publicKey: PasskeyPublicKey;
	/** Lets every signature ask for this passkey directly. */
	credentialId: Uint8Array<ArrayBuffer>;
};

/** `WalletState` as kept in `localStorage`. */
export type StoredState = {
	publicKey: string;
	credentialId: string;
	/** Set when a disconnect kept the wallet for `rememberOnDisconnect`: no accounts until a connect. */
	disconnected?: true;
};

/** A candidate address of a passkey, with the signature serialized for its public key. */
export type PasskeyCandidate = {
	address: string;
	/**
	 * Base64 Sui signature of the signed message for this candidate's public key. Every candidate's
	 * signature verifies, so it does not tell which candidate is the passkey's.
	 */
	signature: string;
};

/** What `onConnect`'s `sign(message)` returns: the one prompt's passkey and candidates. */
export type PasskeyConnectSignature = {
	/**
	 * Base64 ID of the passkey the user picked. Public, like the stored one: a server that saved it
	 * with the passkey's public key finds the user's candidate with it.
	 */
	credentialId: string;
	candidates: ReadonlyArray<PasskeyCandidate>;
};

export type PasskeyWalletOptions = {
	/** One client per supported network, used to build and execute transactions. */
	clients: Array<ClientWithCoreApi>;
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
	/**
	 * Runs when connecting must find the address of an existing passkey: an interactive connect with
	 * no wallet on this browser. `sign(message)` asks for the passkey once and signs `message` as a
	 * Sui personal message, such as a sign-in challenge. It returns the ID of the passkey the user
	 * picked and each candidate address that one signature leaves, with that signature serialized for
	 * it. Return the user's address, for example the candidate a server signed in or the one that
	 * sent transactions. Return `null` when none is known: the wallet then asks for the passkey a
	 * second time, which always identifies the address. Without it, opening an existing passkey
	 * always asks twice.
	 */
	onConnect?: (
		sign: (message: Uint8Array) => Promise<PasskeyConnectSignature>,
	) => Promise<string | null | undefined>;
	/**
	 * Keeps the public key and credential ID on this browser after a disconnect, so the next connect
	 * opens the same wallet without a prompt. Only creating a passkey then opens another wallet on
	 * this browser.
	 *
	 * @default false: a disconnect forgets the wallet, so the next user of a shared browser cannot
	 * see which address was used.
	 */
	rememberOnDisconnect?: boolean;
	/** How the wallet appears in wallet lists, such as the dApp Kit connect modal. */
	wallet?: {
		/**
		 * Wallet name. dApp Kit reconnects a wallet by its name, so keep it stable.
		 *
		 * @default 'Sign in with Passkey'
		 */
		name?: string;
		/** Data URL of an SVG, PNG, WebP or GIF image. Defaults to a person with a key. */
		icon?: WalletIcon;
	};
};
