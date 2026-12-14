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
	 * Picks the wallet's address among the candidates that one passkey signature leaves, for example
	 * the one that sent transactions. Return `null` when none is known: the wallet then asks for the
	 * passkey a second time, which always identifies the address. Without it, opening an existing
	 * passkey always asks twice.
	 */
	findAddress?: (candidates: ReadonlyArray<string>) => Promise<string | null | undefined>;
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
