// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { getWallets } from '@mysten/wallet-standard';
import type { PasskeyWalletOptions } from './types.js';
import { PasskeyWallet } from './wallet.js';

/** Registers a passkey wallet with the Wallet Standard, so dApp Kit lists it with the other wallets. */
export function registerPasskeyWallet(options: PasskeyWalletOptions): {
	wallet: PasskeyWallet;
	unregister: () => void;
} {
	const wallet = new PasskeyWallet(options);
	const unregisterWallet = getWallets().register(wallet);
	const unregister = () => {
		unregisterWallet();
		wallet.dispose();
	};
	return { wallet, unregister };
}
