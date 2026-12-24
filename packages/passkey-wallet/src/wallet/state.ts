// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { PasskeyPublicKey } from '@mysten/sui/keypairs/passkey';
import type { WalletState } from './types.js';

/** The connected wallet of a passkey public key. Throws on a malformed key. */
export function toWalletState({
	publicKey,
	credentialId,
}: {
	publicKey: Uint8Array;
	credentialId: Uint8Array<ArrayBuffer>;
}): WalletState {
	const passkeyPublicKey = new PasskeyPublicKey(publicKey);
	return { address: passkeyPublicKey.toSuiAddress(), publicKey: passkeyPublicKey, credentialId };
}
