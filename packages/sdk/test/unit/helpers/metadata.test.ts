// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizeSuiAddress } from '@mysten/sui/utils';
import { describe, expect, it } from 'vitest';
import { encodeBetMetadata, encodePinnedMetadata } from '../../../src/helpers/metadata.js';

const PARTNER = normalizeSuiAddress('0x9');

describe('encodePinnedMetadata', () => {
	it('encodes valid pairs like bet metadata, the partner first', () => {
		const options = { metadata: { ['k'.repeat(64)]: 'v', round_1: 2 }, partner: PARTNER };

		expect(encodePinnedMetadata(options)).toEqual(encodeBetMetadata(options));
		expect(encodePinnedMetadata(options).keys).toEqual(['partner', 'k'.repeat(64), 'round_1']);
	});

	it.each(['', 'Note', 'my-key', 'é', 'note\n', 'k'.repeat(65)])('rejects the key %j', (key) => {
		expect(() => encodePinnedMetadata({ metadata: { [key]: 'v' } })).toThrow(
			'must be 1 to 64 of a-z, 0-9 and _.',
		);
	});

	it('rejects the key every session bet carries', () => {
		expect(() => encodePinnedMetadata({ metadata: { play_session: '1' } })).toThrow('is reserved');
	});
});

describe('encodeBetMetadata', () => {
	it('leaves the pinned limits to sessions', () => {
		const metadata = Object.fromEntries(
			Array.from({ length: 9 }, (_, i) => [`Key-${i}`, 'v'.repeat(65)]),
		);

		expect(encodeBetMetadata({ metadata }).keys).toHaveLength(9);
	});
});
