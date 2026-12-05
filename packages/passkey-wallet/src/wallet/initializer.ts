// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi, SuiClientTypes } from '@mysten/sui/client';
import { registerPasskeyWallet } from './register.js';
import type { PasskeyWalletOptions } from './types.js';

/**
 * Registers the passkey wallet from dApp Kit's `walletInitializers`, with one client per dApp Kit
 * network.
 */
export function passkeyWalletInitializer(options: Omit<PasskeyWalletOptions, 'clients'>) {
	return {
		id: 'passkey-wallet-initializer',
		initialize({
			networks,
			getClient,
		}: {
			networks: ReadonlyArray<SuiClientTypes.Network>;
			getClient: (network?: SuiClientTypes.Network) => ClientWithCoreApi;
		}) {
			const clients = networks.map((network) => getClient(network));
			const { unregister } = registerPasskeyWallet({ ...options, clients });

			return { unregister };
		},
	};
}
