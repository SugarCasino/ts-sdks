// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { MAX_TIMEOUT_MS, resolvePositiveInteger } from '../../src/wallet/utils.js';

describe('wallet utilities', () => {
	it('returns the default for empty values', () => {
		expect(resolvePositiveInteger({ value: undefined, name: 'Timeout', defaultValue: 1000 })).toBe(
			1000,
		);
		expect(resolvePositiveInteger({ value: '', name: 'Timeout', defaultValue: 1000 })).toBe(1000);
	});

	it('accepts positive integer numbers and strings', () => {
		expect(resolvePositiveInteger({ value: 2500, name: 'Timeout', defaultValue: 1000 })).toBe(2500);
		expect(resolvePositiveInteger({ value: '2500', name: 'Timeout', defaultValue: 1000 })).toBe(
			2500,
		);
	});

	it('rejects non-positive and non-integer values', () => {
		for (const value of [0, -1, 1.5, '0', '-1', '1.5', 'abc']) {
			expect(() => resolvePositiveInteger({ value, name: 'Timeout', defaultValue: 1000 })).toThrow(
				new RangeError('Timeout must be a positive integer.'),
			);
		}
	});

	it('rejects values above the optional maximum', () => {
		const options = { name: 'Timeout', defaultValue: 1000, max: MAX_TIMEOUT_MS };
		expect(resolvePositiveInteger({ ...options, value: MAX_TIMEOUT_MS })).toBe(MAX_TIMEOUT_MS);
		for (const value of [MAX_TIMEOUT_MS + 1, String(MAX_TIMEOUT_MS + 1)]) {
			expect(() => resolvePositiveInteger({ ...options, value })).toThrow(
				new RangeError(`Timeout must be at most ${MAX_TIMEOUT_MS}.`),
			);
		}
	});
});
