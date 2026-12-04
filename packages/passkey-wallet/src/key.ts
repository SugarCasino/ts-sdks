// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { WebCryptoSigner } from '@mysten/webcrypto-signer';
import { mapHashToField } from '@noble/curves/abstract/modular.js';
import { p256 } from '@noble/curves/nist.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { utf8ToBytes } from '@noble/hashes/utils.js';
import { base64urlnopad } from '@scure/base';
import { NAMESPACE } from './constants.js';

const KEY_INFO = utf8ToBytes(`${NAMESPACE}/v1/secp256r1`);

/**
 * Derives the wallet's secp256r1 key from a passkey PRF output. The key is imported as a
 * non-extractable WebCrypto key and the raw bytes are wiped.
 */
export async function deriveSigner(prfOutput: Uint8Array) {
	// 48 bytes reduced modulo the curve order gives a uniform, always valid secret key.
	const secretKey = mapHashToField(
		hkdf(sha256, prfOutput, undefined, KEY_INFO, 48),
		p256.Point.Fn.ORDER,
	);
	const publicKey = p256.getPublicKey(secretKey, false);

	try {
		const privateKey = await crypto.subtle.importKey(
			'jwk',
			{
				kty: 'EC',
				crv: 'P-256',
				d: base64urlnopad.encode(secretKey),
				x: base64urlnopad.encode(publicKey.subarray(1, 33)),
				y: base64urlnopad.encode(publicKey.subarray(33)),
			},
			{ name: 'ECDSA', namedCurve: 'P-256' },
			false,
			['sign'],
		);
		return new WebCryptoSigner(privateKey, p256.Point.fromBytes(publicKey).toBytes(true));
	} finally {
		secretKey.fill(0);
	}
}
