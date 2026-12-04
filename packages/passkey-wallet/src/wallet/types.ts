// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import type { Secp256r1PublicKey } from '@mysten/sui/keypairs/secp256r1';
import type { StandardEventsListeners, WalletIcon } from '@mysten/wallet-standard';
import type { ExportedWebCryptoKeypair, WebCryptoSigner } from '@mysten/webcrypto-signer';

export type WalletEventsMap = {
	[E in keyof StandardEventsListeners]: Parameters<StandardEventsListeners[E]>[0];
};

/** Public data of the connected wallet. */
export type WalletState = {
	address: string;
	publicKey: Secp256r1PublicKey;
	/** Lets the next unlock ask for this passkey directly. */
	credentialId: Uint8Array;
};

/** `WalletState` as kept in `localStorage`. */
export type StoredState = {
	publicKey: string;
	credentialId: string;
};

/** Unlocked key, ready to sign until `expiresAt`. */
export type Session = { signer: WebCryptoSigner; expiresAt: number };

/** `Session` as kept in IndexedDB. `privateKey` is a non-extractable CryptoKey. */
export type StoredSession = ExportedWebCryptoKeypair & { expiresAt: number };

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
		/** Data URL of an SVG, PNG, WebP or GIF image. Defaults to a person with a key. */
		icon?: WalletIcon;
	};
};
