// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { StandardConnectOutput } from '@mysten/wallet-standard';

/** Name of the feature that creates a new passkey and connects its wallet. */
export const PasskeyWalletCreate = 'passkey-wallet:create';

/** Name of the feature that opens the wallet of an existing passkey. */
export const PasskeyWalletRecover = 'passkey-wallet:recover';

/** Options of `create()`. */
export type CreatePasskeyWalletOptions = {
	/**
	 * Name of the new passkey in the password manager, such as the user's email, so a user with
	 * several wallets can tell them apart. Defaults to `rpName`.
	 */
	label?: string;
};

export type PasskeyWalletCreateMethod = (
	input?: CreatePasskeyWalletOptions,
) => Promise<StandardConnectOutput>;

export type PasskeyWalletRecoverMethod = () => Promise<StandardConnectOutput>;

/** Wallet Standard feature that creates a new passkey, which gives a new address. */
export type PasskeyWalletCreateFeature = {
	[PasskeyWalletCreate]: { version: '1.0.0'; create: PasskeyWalletCreateMethod };
};

/** Wallet Standard feature that opens the wallet of an existing passkey with one prompt. */
export type PasskeyWalletRecoverFeature = {
	[PasskeyWalletRecover]: { version: '1.0.0'; recover: PasskeyWalletRecoverMethod };
};
