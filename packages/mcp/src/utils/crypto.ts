// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { randomUUID, timingSafeEqual } from 'node:crypto';
import { fromHex } from '@mysten/sui/utils';
import { bytesToHex, randomBytes } from '@noble/hashes/utils.js';

export const EXECUTION_REQUEST_ID_BYTES = 16;
export const WALLET_STATE_TOKEN_BYTES = 32;
const HEX_DIGITS_PER_BYTE = 2;

export const HEX_16_BYTE_PATTERN: RegExp = new RegExp(
	`^[0-9a-f]{${EXECUTION_REQUEST_ID_BYTES * HEX_DIGITS_PER_BYTE}}$`,
	'iu',
);

export const HEX_32_BYTE_PATTERN: RegExp = new RegExp(
	`^[0-9a-f]{${WALLET_STATE_TOKEN_BYTES * HEX_DIGITS_PER_BYTE}}$`,
	'iu',
);

export function equalBytes({ a, b }: { a: Uint8Array; b: Uint8Array }): boolean {
	return a.length === b.length && timingSafeEqual(a, b);
}

export function sameState({ left, right }: { left: string; right: string }): boolean {
	if (
		left.length !== right.length ||
		!HEX_32_BYTE_PATTERN.test(left) ||
		!HEX_32_BYTE_PATTERN.test(right)
	) {
		return false;
	}

	return equalBytes({ a: fromHex(left), b: fromHex(right) });
}

export function randomHex(byteLength: number): string {
	return bytesToHex(randomBytes(byteLength));
}

export function randomUuid(): string {
	return randomUUID();
}
