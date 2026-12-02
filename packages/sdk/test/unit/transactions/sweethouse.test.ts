// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import { describe, expect, it } from 'vitest';
import { transactionAmount } from '../../../src/transactions/shared.js';
import {
	buildClaimOwnSweetHouseRedeemRequestAfterDelayTransaction,
	buildDepositSweetHouseTransaction,
	buildRedeemSweetHouseRequestTransaction,
} from '../../../src/transactions/sweethouse.js';
import { TEST_CONFIG } from '../../utils.js';
import { getMoveCall } from './utils.js';

const SWEETHOUSE_CONFIG = {
	...TEST_CONFIG,
	packageIds: {
		...TEST_CONFIG.packageIds,
		core: '0x111',
	},
	objectIds: {
		...TEST_CONFIG.objectIds,
		sweetHouse: '0x222',
	},
};

describe('transactionAmount', () => {
	it('requires exact base units for transaction amounts', () => {
		expect(() => transactionAmount(0.5)).toThrow(RangeError);
		expect(() => transactionAmount(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
		expect(transactionAmount(9007199254740993n)).toBe(9007199254740993n);
	});

	it('accepts the full u64 range', () => {
		expect(transactionAmount(0)).toBe(0n);
		expect(transactionAmount(2n ** 64n - 1n)).toBe(2n ** 64n - 1n);
	});

	it.each([-1, -1n, 2n ** 64n])('rejects out-of-range amount %s', (value) => {
		expect(() => transactionAmount(value)).toThrow(
			'Transaction amounts must be between 0 and 2^64 - 1.',
		);
	});

	it.each(['', '1', true, null, undefined, {}])('rejects non-numeric amount %j', (value) => {
		expect(() => {
			Reflect.apply(transactionAmount, undefined, [value]);
		}).toThrow('Transaction amounts must be numbers or bigint.');
	});
});

describe('SweetHouse transaction builder', () => {
	it('builds a public pool deposit and transfers returned staked coins to the owner', () => {
		const tx = buildDepositSweetHouseTransaction({
			owner: '0x123',
			coinType: '0x2::sui::SUI',
			amount: 1_000,
			useGasCoin: false,
			config: SWEETHOUSE_CONFIG,
		});
		const data = tx.getData();
		const depositCall = getMoveCall(data, 1);

		expect(data.sender).toBe(normalizeSuiAddress('0x123'));
		expect(data.commands[0]?.$kind).toBe('$Intent');
		expect(depositCall.package).toBe(normalizeSuiAddress(SWEETHOUSE_CONFIG.packageIds.core));
		expect(depositCall.module).toBe('sweethouse');
		expect(depositCall.function).toBe('deposit_public_pool_and_mint_staked_coins');
		expect(depositCall.typeArguments).toEqual([normalizeStructTag('0x2::sui::SUI')]);
		expect(depositCall.arguments).toHaveLength(2);
		expect(data.commands[2]?.TransferObjects).toBeDefined();
	});

	it('builds a redeem request with the staked coin and Clock', () => {
		const tx = buildRedeemSweetHouseRequestTransaction({
			owner: '0x123',
			coinType: '0x2::sui::SUI',
			amount: 500,
			config: SWEETHOUSE_CONFIG,
		});
		const data = tx.getData();
		const call = getMoveCall(data, 1);

		expect(data.commands[0]?.$kind).toBe('$Intent');
		expect(call.package).toBe(normalizeSuiAddress(SWEETHOUSE_CONFIG.packageIds.core));
		expect(call.module).toBe('sweethouse');
		expect(call.function).toBe('redeem_request');
		expect(call.typeArguments).toEqual([normalizeStructTag('0x2::sui::SUI')]);
		expect(call.arguments).toHaveLength(3);
	});

	it('builds a delayed own redeem request claim with the request id and Clock', () => {
		const tx = buildClaimOwnSweetHouseRedeemRequestAfterDelayTransaction({
			owner: '0x123',
			coinType: '0x2::sui::SUI',
			requestId: '0x444',
			config: SWEETHOUSE_CONFIG,
		});
		const call = getMoveCall(tx.getData(), 0);

		expect(call.package).toBe(normalizeSuiAddress(SWEETHOUSE_CONFIG.packageIds.core));
		expect(call.module).toBe('sweethouse');
		expect(call.function).toBe('claim_own_redeem_request_after_delay');
		expect(call.typeArguments).toEqual([normalizeStructTag('0x2::sui::SUI')]);
		expect(call.arguments).toHaveLength(3);
	});
});
