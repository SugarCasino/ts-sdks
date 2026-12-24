// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, expectTypeOf, it } from 'vitest';
import { COIN_SIDES, type CoinSide, type Game, GAMES } from '@sugarcasino/sdk/games';
import {
	MAX_PROVIDER_PAGES,
	MAX_TIMEOUT_MS,
	requireChoice,
	requireGame,
	requireNextCursor,
	resolvePositiveInteger,
} from '../../src/utils/validation.js';

describe('requireChoice', () => {
	it.each(COIN_SIDES)('accepts %s and infers the choice type', (value) => {
		const side = requireChoice({ value, choices: COIN_SIDES, fieldName: 'side' });
		expect(side).toBe(value);
		expectTypeOf(side).toEqualTypeOf<CoinSide>();
	});

	it.each([undefined, null, '', 'edge', ' heads ', 0])('rejects invalid choice %s', (value) => {
		expect(() => requireChoice({ value, choices: COIN_SIDES, fieldName: 'side' })).toThrow(
			new TypeError('Invalid side. Choose one of: heads, tails.'),
		);
	});

	it('accepts an empty string when it is a supported choice', () => {
		expect(requireChoice({ value: '', choices: [''] as const, fieldName: 'choice' })).toBe('');
	});
});

describe('requireGame', () => {
	it.each(GAMES)('accepts and trims %s', (game) => {
		const result = requireGame(` ${game} `);
		expect(result).toBe(game);
		expectTypeOf(result).toEqualTypeOf<Game>();
	});

	it.each([undefined, null, '', ' ', 0])('rejects missing game %s', (value) => {
		expect(() => requireGame(value)).toThrow(new TypeError('Missing required field: game.'));
	});

	it('preserves the error for unsupported games', () => {
		expect(() => requireGame('slots')).toThrow(
			new RangeError(`Unsupported game: slots. Use one of: ${GAMES.join(', ')}.`),
		);
	});
});

describe('requireNextCursor', () => {
	it('rejects missing or repeated cursors and stops at the page limit', () => {
		const seen = new Set<string>();
		expect(() =>
			requireNextCursor({ cursor: null, seenCursors: seen, errorMessage: 'bad cursor' }),
		).toThrow('bad cursor');
		for (let page = 1; page < MAX_PROVIDER_PAGES; page++) {
			expect(
				requireNextCursor({ cursor: `c${page}`, seenCursors: seen, errorMessage: 'bad cursor' }),
			).toBe(`c${page}`);
		}
		expect(() =>
			requireNextCursor({ cursor: 'c1', seenCursors: seen, errorMessage: 'bad cursor' }),
		).toThrow('bad cursor');
		expect(() =>
			requireNextCursor({ cursor: 'last', seenCursors: seen, errorMessage: 'bad cursor' }),
		).toThrow(/more than 100 pages/u);
	});
});

describe('resolvePositiveInteger', () => {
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
