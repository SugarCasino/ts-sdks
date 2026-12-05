// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// oxlint-disable eslint/max-classes-per-file -- Small error classes stay together, as in @mysten/dapp-kit-core.

/** Shared by every copy of this package, so `instanceof` works across copies. */
const ERROR_BRAND = Symbol.for('@sugarcasino/passkey-wallet/error');

/** Base class of the errors a user can recover from. */
export class PasskeyWalletError extends Error {
	static override [Symbol.hasInstance](value: unknown): boolean {
		if (super[Symbol.hasInstance](value)) {
			return true;
		}

		// An error from another copy of the package (npm or yarn can install two): match by name.
		return (
			typeof value === 'object' &&
			value !== null &&
			ERROR_BRAND in value &&
			(this === PasskeyWalletError || ('name' in value && value.name === this.prototype.name))
		);
	}
}

/** The user closed or refused the passkey prompt, or it timed out. Retrying asks again. */
export class PasskeyCancelledError extends PasskeyWalletError {}

/** The passkey manager does not support the WebAuthn PRF extension, so it cannot unlock a wallet. */
export class PasskeyPrfUnsupportedError extends PasskeyWalletError {}

/** The chosen passkey opens another wallet than the connected one. */
export class PasskeyWalletMismatchError extends PasskeyWalletError {}

/** The browser blocked the wallet popup. Retrying from a click opens it. */
export class PasskeyWalletPopupBlockedError extends PasskeyWalletError {}

Object.defineProperty(PasskeyWalletError.prototype, ERROR_BRAND, { value: true });

// Literal names, as on built-in errors: minifiers rename classes.
PasskeyWalletError.prototype.name = 'PasskeyWalletError';
PasskeyCancelledError.prototype.name = 'PasskeyCancelledError';
PasskeyPrfUnsupportedError.prototype.name = 'PasskeyPrfUnsupportedError';
PasskeyWalletMismatchError.prototype.name = 'PasskeyWalletMismatchError';
PasskeyWalletPopupBlockedError.prototype.name = 'PasskeyWalletPopupBlockedError';
