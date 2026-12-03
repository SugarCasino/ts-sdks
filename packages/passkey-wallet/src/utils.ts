// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Wallet } from '@mysten/wallet-standard';
import { getWalletFeature, type UiWallet } from '@wallet-standard/ui';
import {
	type CreatePasskeyWalletOptions,
	PasskeyWalletCreate,
	type PasskeyWalletCreateFeature,
	PasskeyWalletRecover,
	type PasskeyWalletRecoverFeature,
} from './features.js';
import type { PasskeyWallet } from './wallet.js';

type PasskeyWalletFeatures = PasskeyWalletCreateFeature & PasskeyWalletRecoverFeature;

/** Whether a wallet, such as one from dApp Kit's `useWallets()`, is a passkey wallet. */
export function isPasskeyWallet(wallet: UiWallet): boolean;
export function isPasskeyWallet(wallet: Wallet): wallet is PasskeyWallet;
export function isPasskeyWallet(wallet: Wallet | UiWallet) {
	return isWalletHandle(wallet)
		? wallet.features.includes(PasskeyWalletCreate)
		: PasskeyWalletCreate in wallet.features;
}

/**
 * Creates a new passkey, which gives a new address, and connects its wallet. Then call dApp Kit's
 * `connectWallet()` so it marks the wallet as connected.
 */
export async function createPasskeyWallet(
	wallet: Wallet | UiWallet,
	options?: CreatePasskeyWalletOptions,
) {
	return getFeatures(wallet)[PasskeyWalletCreate].create(options);
}

/**
 * Opens the wallet of an existing passkey, such as one synced from another device, with one prompt.
 * Then call dApp Kit's `connectWallet()` so it marks the wallet as connected.
 */
export async function recoverPasskeyWallet(wallet: Wallet | UiWallet) {
	return getFeatures(wallet)[PasskeyWalletRecover].recover();
}

function getFeatures(wallet: Wallet | UiWallet): PasskeyWalletFeatures {
	if (!isWalletHandle(wallet)) {
		if (isPasskeyWallet(wallet)) {
			return wallet.features;
		}
	} else if (isPasskeyWallet(wallet)) {
		// oxlint-disable typescript/no-unsafe-type-assertion -- getWalletFeature returns unknown; isPasskeyWallet checked the feature names.
		return {
			[PasskeyWalletCreate]: getWalletFeature(
				wallet,
				PasskeyWalletCreate,
			) as PasskeyWalletCreateFeature[typeof PasskeyWalletCreate],
			[PasskeyWalletRecover]: getWalletFeature(
				wallet,
				PasskeyWalletRecover,
			) as PasskeyWalletRecoverFeature[typeof PasskeyWalletRecover],
		};
		// oxlint-enable typescript/no-unsafe-type-assertion
	}

	throw new Error(`${wallet.name} is not a passkey wallet.`);
}

function isWalletHandle(wallet: Wallet | UiWallet): wallet is UiWallet {
	// TypeScript does not narrow readonly arrays with Array.isArray.
	return Array.isArray(wallet.features);
}
