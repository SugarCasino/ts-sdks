// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export { PasskeyCancelledError, PasskeyNotConnectedError, PasskeyWalletError } from './errors.js';
export type { CreatePasskeyWalletOptions, PasskeyWalletCreateOutput } from './wallet/features.js';
export { passkeyWalletInitializer } from './wallet/initializer.js';
export { registerPasskeyWallet } from './wallet/register.js';
export { createPasskeyWallet, isPasskeyWallet } from './wallet/utils.js';
export type { PasskeyWallet } from './wallet/wallet.js';
export type {
	PasskeyCandidate,
	PasskeyConnectSignature,
	PasskeyWalletOptions,
} from './wallet/types.js';
