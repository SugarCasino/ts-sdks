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

/** Most pairs `play_session` pins to a session (`ETooManyPinnedPairs`). */
const MAX_PINNED_PAIRS = 8;
/** Longest value `play_session` accepts, pinned or sent by a session bet (`EMetadataTooLong`). */
const MAX_METADATA_VALUE_BYTES = 64;
/** Pinned metadata keys `play_session` accepts (`EInvalidMetadataKey`): 1 to 64 of `[a-z0-9_]`. */
const METADATA_KEY_PATTERN = /^[a-z0-9_]{1,64}$/u;
/**
 * `play_session` adds this key to every session bet and refuses it as a pinned key
 * (`EReservedMetadataKey`).
 */
const SESSION_BET_METADATA_KEY = 'play_session';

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

function assertSessionMetadataValues({ keys, values }: EncodedBetMetadata): void {
	const index = values.findIndex((value) => value.length > MAX_METADATA_VALUE_BYTES);
	if (index !== -1) {
		throw new RangeError(`Metadata value of "${keys[index]}" must fit in 64 bytes.`);
	}
}

/** Bet metadata pinned when a play session opens, within the limits `play_session` enforces. */
export function encodePinnedMetadata(
	options: WithPartner<{ metadata?: BetMetadataInput | undefined }>,
): EncodedBetMetadata {
	const pinned = encodeBetMetadata(options);
	if (pinned.keys.length > MAX_PINNED_PAIRS) {
		throw new RangeError('A session supports at most 8 pinned pairs including the partner.');
	}
	assertSessionMetadataValues(pinned);
	for (const key of pinned.keys) {
		if (!METADATA_KEY_PATTERN.test(key)) {
			throw new TypeError(`Pinned metadata key "${key}" must be 1 to 64 of a-z, 0-9 and _.`);
		}
		if (key === SESSION_BET_METADATA_KEY) {
			throw new TypeError(`Metadata key "${key}" is reserved: every session bet carries it.`);
		}
	}
	return pinned;
}

/**
 * The own metadata of a play session bet, without the partner: it was pinned when the session
 * opened.
 */
export function encodeSessionBetMetadata(
	metadata: BetMetadataInput | undefined,
): EncodedBetMetadata {
	const encoded = encodeBetMetadata({ metadata });
	assertSessionMetadataValues(encoded);
	return encoded;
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
