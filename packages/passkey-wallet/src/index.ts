// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export {
	PasskeyCancelledError,
	PasskeyPrfUnsupportedError,
	PasskeyWalletError,
	PasskeyWalletMismatchError,
} from './errors.js';
export type { CreatePasskeyWalletOptions } from './features.js';
export { passkeyWalletInitializer } from './initializer.js';
export { createPasskeyWallet, isPasskeyWallet, recoverPasskeyWallet } from './utils.js';
export { PasskeyWallet, registerPasskeyWallet } from './wallet.js';
export type { PasskeyWalletOptions } from './wallet.js';
