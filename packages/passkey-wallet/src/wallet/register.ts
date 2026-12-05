// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { getWallets } from '@mysten/wallet-standard';
import type { PasskeyWalletOptions } from './types.js';
import { PasskeyWallet } from './wallet.js';

/**
 * Registers the passkey wallet with the Wallet Standard, so dApp Kit lists it with the other
 * wallets. The passkey and key stay on the wallet origin served by `createPasskeyWalletHost()`.
 */
export function registerPasskeyWallet(options: PasskeyWalletOptions) {
	const wallet = new PasskeyWallet(options);
	const unregisterWallet = getWallets().register(wallet);
	const unregister = () => {
		unregisterWallet();
		wallet.dispose();
	};
	return { wallet, unregister };
}
