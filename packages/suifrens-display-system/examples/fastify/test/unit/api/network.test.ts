// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { parseNetwork } from '../../../src/api/lib/network.js';

describe('Network argument parsing', () => {
	it('defaults to mainnet and accepts both network argument forms', () => {
		expect(parseNetwork([])).toBe('mainnet');
		expect(parseNetwork(['--network', 'mainnet'])).toBe('mainnet');
		expect(parseNetwork(['--network', 'testnet'])).toBe('testnet');
		expect(parseNetwork(['--network=testnet'])).toBe('testnet');
	});

	it.each([['--network', 'devnet'], ['--network'], ['--network=']])(
		'rejects invalid or missing network values: %j',
		(...args) => {
			expect(() => parseNetwork(args)).toThrow(
				'Invalid "--network" value. Use "mainnet" or "testnet".',
			);
		},
	);
});
