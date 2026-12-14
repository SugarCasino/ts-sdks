// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SUI_TYPE_ARG } from '@mysten/sui/utils';
import { describe, expect, it } from 'vitest';
import type { buildCoinflipTransaction } from '../../../src/transactions/coinflip.js';
import { buildPlinkoTransaction } from '../../../src/transactions/plinko.js';
import { createContractCallMock, getFirstMockArg, TEST_CONFIG } from '../../utils.js';
import { loadTransactionModuleWithMock } from './utils.js';

describe('plinko transaction builder', () => {
	it('passes the validated config id into the generated helper', async () => {
		const playV2 = createContractCallMock();
		const { buildPlinkoTransaction: buildPlinkoTransactionWithMock } =
			await loadTransactionModuleWithMock<{
				buildPlinkoTransaction: (
					options: Record<string, unknown>,
				) => ReturnType<typeof buildCoinflipTransaction>;
			}>(
				'../../../src/contracts/plinko/plinko.js',
				{ playV2 },
				'../../../src/transactions/plinko.js',
			);

		buildPlinkoTransactionWithMock({
			owner: '0x123',
			coinType: SUI_TYPE_ARG,
			stake: 1000,
			configId: 7,
			config: TEST_CONFIG,
		});

		const options = getFirstMockArg(playV2);
		expect(options.arguments[4]).toBe(7);
	});

	it('rejects config ids outside the u8 range', () => {
		expect(() =>
			buildPlinkoTransaction({
				owner: '0x123',
				coinType: SUI_TYPE_ARG,
				stake: 1000,
				configId: 256,
				config: TEST_CONFIG,
			}),
		).toThrow('Value must be a u8 integer');
	});
});
