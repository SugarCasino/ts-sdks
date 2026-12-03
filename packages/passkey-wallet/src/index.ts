// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export {
	PasskeyCancelledError,
	PasskeyPrfUnsupportedError,
	PasskeyWalletError,
	PasskeyWalletMismatchError,
} from './errors.js';
export { PasskeyWallet, registerPasskeyWallet } from './wallet.js';
export type { CreatePasskeyWalletOptions, PasskeyWalletOptions } from './wallet.js';
