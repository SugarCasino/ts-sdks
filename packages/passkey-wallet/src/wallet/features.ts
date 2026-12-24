// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { StandardConnectOutput } from '@mysten/wallet-standard';

/** The latest API version of the create API. */
export type PasskeyWalletCreateVersion = '1.0.0';

/** Options of the create feature, which `createPasskeyWallet()` takes with the `wallet`. */
export type CreatePasskeyWalletOptions = {
	/**
	 * Name of the new passkey in the password manager, such as the user's email, so a user with
	 * several wallets can tell them apart. Defaults to `rpName`.
	 */
	label?: string;
};

/** What `createPasskeyWallet()` returns: the connected accounts and the new passkey's ID. */
export type PasskeyWalletCreateOutput = StandardConnectOutput & {
	/**
	 * Base64 ID of the new passkey, public like the stored one, such as for a server to save with the
	 * address.
	 */
	credentialId: string;
};

export type PasskeyWalletCreateMethod = (
	input?: CreatePasskeyWalletOptions,
) => Promise<PasskeyWalletCreateOutput>;

/** Wallet Standard feature that creates a new passkey, which gives a new address. */
export type PasskeyWalletCreateFeature = {
	[PasskeyWalletCreate]: {
		/** Version of the feature API. */
		version: PasskeyWalletCreateVersion;
		create: PasskeyWalletCreateMethod;
	};
};

/** Name of the feature that creates a new passkey and connects its wallet. */
export const PasskeyWalletCreate = 'passkey-wallet:create';
