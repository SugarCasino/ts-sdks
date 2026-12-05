// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Secp256r1PublicKey } from '@mysten/sui/keypairs/secp256r1';
import { fromBase64 } from '@mysten/sui/utils';
import { decodeJwtSession } from '@mysten/window-wallet-core';

/** The dApp's side of a connection: the wallet's token and the account it opens. */
export type Connection = { session: string; address: string; publicKey: Secp256r1PublicKey };

/** Reads the account of a connection token. Its signature is checked by the wallet, not here. */
export function parseConnection(session: string): Connection | null {
	try {
		const { exp, payload } = decodeJwtSession(session);
		const [account] = payload.accounts;
		if (account == null || exp * 1000 <= Date.now()) {
			return null;
		}

		const publicKey = new Secp256r1PublicKey(fromBase64(account.publicKey));
		if (publicKey.toSuiAddress() !== account.address) {
			return null;
		}

		return { session, address: account.address, publicKey };
	} catch {
		return null;
	}
}
