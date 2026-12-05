// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import type { StandardEventsListeners, WalletIcon } from '@mysten/wallet-standard';

export type WalletEventsMap = {
	[E in keyof StandardEventsListeners]: Parameters<StandardEventsListeners[E]>[0];
};

/**
 * Options of the passkey wallet. The passkey and the key stay on a separate wallet origin, served
 * by `createPasskeyWalletHost()`. The dApp only asks for signatures.
 */
export type PasskeyWalletOptions = {
	/** One client per supported network, used to build and execute transactions. */
	clients: Array<ClientWithCoreApi>;
	host: {
		/**
		 * URL of the wallet page, on another origin than the dApp, such as
		 * `https://wallet.example.com/`.
		 */
		url: string;
		/** Name of the dApp shown in the wallet's approval screens. Defaults to the dApp's hostname. */
		appName?: string;
		/** Icon of the dApp shown in the wallet's approval screens, as a data URL. */
		appIcon?: WalletIcon;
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
