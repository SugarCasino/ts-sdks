// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SUI_TYPE_ARG } from '@mysten/sui/utils';
import { describe, expect, it } from 'vitest';
import type { buildCoinflipTransaction } from '../../../src/transactions/coinflip.js';
import { buildKenoTransaction } from '../../../src/transactions/keno.js';
import { createContractCallMock, getFirstMockArg, TEST_CONFIG } from '../../utils.js';
import { loadTransactionModuleWithMock } from './utils.js';

describe('keno transaction builder', () => {
	it('passes the validated config id and picks into the generated helper', async () => {
		const playV2 = createContractCallMock();
		const { buildKenoTransaction: buildKenoTransactionWithMock } =
			await loadTransactionModuleWithMock<{
				buildKenoTransaction: (
					options: Record<string, unknown>,
				) => ReturnType<typeof buildCoinflipTransaction>;
			}>('../../../src/contracts/keno/keno.js', { playV2 }, '../../../src/transactions/keno.js');

		buildKenoTransactionWithMock({
			owner: '0x123',
			coinType: SUI_TYPE_ARG,
			stake: 1000,
			configId: 2,
			picks: [1, 7, 20],
			config: TEST_CONFIG,
		});

		const options = getFirstMockArg(playV2);
		expect(options.arguments[4]).toBe(2);
		expect(options.arguments[5]).toEqual([1, 7, 20]);
	});

	it('rejects invalid picks', () => {
		expect(() =>
			buildKenoTransaction({
				owner: '0x123',
				coinType: SUI_TYPE_ARG,
				stake: 1000,
				configId: 2,
				picks: [1, 256],
				config: TEST_CONFIG,
			}),
		).toThrow('Value must be a u8 integer');
	});
});
