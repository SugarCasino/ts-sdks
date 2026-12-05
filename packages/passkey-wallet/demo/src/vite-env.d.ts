// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

/// <reference types="vite/client" />

interface ImportMetaEnv {
	/** Wallet host URL the demo app opens, on another origin. */
	readonly VITE_WALLET_HOST_URL?: string;
	/** Demo app origin the wallet host serves. */
	readonly VITE_APP_ORIGIN?: string;
	/** Session length of the wallet host, in milliseconds. `0` asks for the passkey every time. */
	readonly VITE_SESSION_DURATION_MS?: string;
}
