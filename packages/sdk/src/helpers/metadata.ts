// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { fromHex, isValidSuiAddress, normalizeSuiAddress } from '@mysten/sui/utils';
import type {
	BetMetadataInput,
	BetMetadataValue,
	EncodedBetMetadata,
	WithPartner,
} from '../types/index.js';

const PARTNER_METADATA_KEY = 'partner';

const RESERVED_METADATA_KEYS: Set<string> = new Set([PARTNER_METADATA_KEY, 'referrer']);

const TEXT_ENCODER: TextEncoder = new TextEncoder();

// Only full Sui addresses are hex-decoded; numbers and other hex-like text stay UTF-8.
function encodeString(value: string): Uint8Array<ArrayBuffer> {
	return isValidSuiAddress(value) ? fromHex(value) : TEXT_ENCODER.encode(value);
}

function encodeMetadataValue(value: BetMetadataValue): Array<number> {
	if (value instanceof Uint8Array) {
		return Array.from(value);
	}

	if (Array.isArray(value)) {
		return value;
	}

	return Array.from(encodeString(String(value)));
}

export function encodeBetMetadata({
	metadata,
	partner,
}: WithPartner<{
	metadata?: BetMetadataInput | undefined;
}> = {}): EncodedBetMetadata {
	const keys: Array<string> = [];
	const values: Array<Array<number>> = [];

	for (const [key, value] of Object.entries(metadata ?? {})) {
		if (RESERVED_METADATA_KEYS.has(key)) {
			console.warn(`Metadata key "${key}" is reserved and will be ignored when parsing metadata.`);
			continue;
		}

		if (value == null) {
			continue;
		}

		keys.push(key);
		values.push(encodeMetadataValue(value));
	}

	if (partner != null && partner.trim() !== '') {
		keys.unshift(PARTNER_METADATA_KEY);
		values.unshift(encodeMetadataValue(partner));
	}

	return {
		keys,
		values,
	};
}

export function resolvePartnerAddress(partner: string | undefined): string | undefined {
	if (partner === undefined) {
		return undefined;
	}

	if (typeof partner !== 'string' || partner.trim().length === 0) {
		throw new TypeError('Partner must be a non-empty string');
	}

	const normalizedPartner = normalizeSuiAddress(partner);

	if (!isValidSuiAddress(normalizedPartner)) {
		throw new TypeError('Invalid partner address');
	}

	return normalizedPartner;
}
