// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SUI_TYPE_ARG } from '@mysten/sui/utils';
import { describe, expect, it } from 'vitest';
import type { buildCoinflipTransaction } from '../../../src/transactions/coinflip.js';
import { buildRangeTransaction as buildRange } from '../../../src/transactions/range.js';
import { RANGE_POINT_LIMIT } from '../../../src/utils/constants.js';
import { createContractCallMock, getFirstMockArg, TEST_CONFIG } from '../../utils.js';
import { loadTransactionModuleWithMock } from './utils.js';

describe('range transaction builder', () => {
	it('converts range points and out-of-range flag before calling the generated helper', async () => {
		const playV2 = createContractCallMock();
		const { buildRangeTransaction } = await loadTransactionModuleWithMock<{
			buildRangeTransaction: (
				options: Record<string, unknown>,
			) => ReturnType<typeof buildCoinflipTransaction>;
		}>('../../../src/contracts/range/range.js', { playV2 }, '../../../src/transactions/range.js');

		buildRangeTransaction({
			owner: '0x123',
			coinType: SUI_TYPE_ARG,
			stake: 1000,
			leftPoint: 0.95,
			rightPoint: 1.05,
			outOfRange: true,
			config: TEST_CONFIG,
		});

		const options = getFirstMockArg(playV2);
		expect(options.arguments[4]).toBe(950000n);
		expect(options.arguments[5]).toBe(1050000n);
		expect(options.arguments[6]).toBe(true);
	});

	it.each([
		{ leftPoint: -0.5, rightPoint: 10 },
		{ leftPoint: 20, rightPoint: 10 },
		{ leftPoint: 10, rightPoint: 10 },
		{ leftPoint: 0, rightPoint: 100.5 },
		{ leftPoint: Number.NaN, rightPoint: 10 },
		{ leftPoint: 0, rightPoint: Number.POSITIVE_INFINITY },
	])('rejects range points $leftPoint to $rightPoint', (points) => {
		expect(() =>
			buildRange({
				owner: '0x123',
				coinType: SUI_TYPE_ARG,
				stake: 1000,
				config: TEST_CONFIG,
				...points,
			}),
		).toThrow(RangeError);
	});

	it('accepts the full range up to RANGE_POINT_LIMIT', async () => {
		const playV2 = createContractCallMock();
		const { buildRangeTransaction } = await loadTransactionModuleWithMock<{
			buildRangeTransaction: typeof buildRange;
		}>('../../../src/contracts/range/range.js', { playV2 }, '../../../src/transactions/range.js');

		buildRangeTransaction({
			owner: '0x123',
			coinType: SUI_TYPE_ARG,
			stake: 1000,
			leftPoint: 0,
			rightPoint: 100,
			config: TEST_CONFIG,
		});

		const options = getFirstMockArg(playV2);
		expect(options.arguments[4]).toBe(0n);
		expect(options.arguments[5]).toBe(BigInt(RANGE_POINT_LIMIT));
	});
});
