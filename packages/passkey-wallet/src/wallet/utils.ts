// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Wallet } from '@mysten/wallet-standard';
import { getWalletFeature, type UiWallet } from '@wallet-standard/ui';
import {
	type CreatePasskeyWalletOptions,
	PasskeyWalletCreate,
	type PasskeyWalletCreateFeature,
	type PasskeyWalletCreateOutput,
} from './features.js';
import type { PasskeyWallet } from './wallet.js';

/** Features the passkey wallet adds to the Wallet Standard. */
type PasskeyWalletFeatures = PasskeyWalletCreateFeature;

/** Whether a wallet, such as one from dApp Kit's `useWallets()`, is a passkey wallet. */
export function isPasskeyWallet(wallet: UiWallet): boolean;
export function isPasskeyWallet(wallet: Wallet): wallet is PasskeyWallet;
export function isPasskeyWallet(wallet: Wallet | UiWallet): boolean {
	return isWalletHandle(wallet)
		? wallet.features.includes(PasskeyWalletCreate)
		: PasskeyWalletCreate in wallet.features;
}

/**
 * Creates a new passkey, which gives a new address, and connects its wallet. Returns its accounts
 * and the new passkey's ID. Then call dApp Kit's `connectWallet()` so it marks the wallet as
 * connected.
 */
export async function createPasskeyWallet(
	wallet: Wallet | UiWallet,
	options?: CreatePasskeyWalletOptions,
): Promise<PasskeyWalletCreateOutput> {
	return getFeature({ wallet, name: PasskeyWalletCreate }).create(options);
}

function getFeature<TName extends keyof PasskeyWalletFeatures>({
	wallet,
	name,
}: {
	wallet: Wallet | UiWallet;
	name: TName;
}): PasskeyWalletFeatures[TName] {
	if (!isWalletHandle(wallet)) {
		if (isPasskeyWallet(wallet)) {
			return wallet.features[name];
		}
	} else if (isPasskeyWallet(wallet)) {
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- getWalletFeature returns unknown; isPasskeyWallet checked the wallet.
		return getWalletFeature(wallet, name) as PasskeyWalletFeatures[TName];
	}

	throw new Error(`${wallet.name} is not a passkey wallet.`);
}

function isWalletHandle(wallet: Wallet | UiWallet): wallet is UiWallet {
	// TypeScript does not narrow readonly arrays with Array.isArray:
	// https://github.com/microsoft/TypeScript/issues/17002
	return Array.isArray(wallet.features);
}
