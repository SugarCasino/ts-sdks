// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type * as SuiTransactions from '@mysten/sui/transactions';
import { fromHex, normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import { describe, expect, it, vi } from 'vitest';
import {
	buildSharedStandardGameBetTransaction,
	createBaseTransaction,
} from '../../../src/transactions/shared.js';
import { encodeUtf8, TEST_CONFIG } from '../../utils.js';
import { createZeroCoinThunk } from './utils.js';

describe('shared transaction helpers', () => {
	it('accepts an explicit undefined partner and metadata without changing the wager', () => {
		const tx = buildSharedStandardGameBetTransaction({
			config: TEST_CONFIG,
			owner: '0xabc',
			coinType: '0x2::sui::SUI',
			stake: 1000,
			partner: undefined,
			metadata: undefined,
			betCount: undefined,
			cashStake: undefined,
			buildRewardCoin: (context) => {
				expect(context.metadata).toEqual({ keys: [], values: [] });
				expect(context.stake).toBe(1000n);
				expect(context.cashStake).toBe(1000n);
				expect(context.betCount).toBe(1n);
				return createZeroCoinThunk(context.coinType);
			},
		});

		expect(tx.getData().sender).toBe(normalizeSuiAddress('0xabc'));
	});

	it('creates a base transaction with normalized owner address and configured gas budget', () => {
		const tx = createBaseTransaction({
			owner: '0xabc',
			gasBudget: 999,
		});
		const data = tx.getData();

		expect(data.sender).toBe(normalizeSuiAddress('0xabc'));
		expect(data.gasData?.budget).toBe('999');
	});

	it('resolves standard game bet context before invoking the reward builder', () => {
		type RewardContext = Parameters<
			Parameters<typeof buildSharedStandardGameBetTransaction>[0]['buildRewardCoin']
		>[0];
		let context: RewardContext | undefined;

		const partner = normalizeSuiAddress('0x123');
		const tx = buildSharedStandardGameBetTransaction({
			config: TEST_CONFIG,
			owner: '0xabc',
			coinType: '0x2::sui::SUI',
			stake: 1000,
			cashStake: 2500,
			betCount: 3,
			metadata: {
				label: 'vip',
			},
			partner,
			useGasCoin: false,
			buildRewardCoin: (resolvedContext) => {
				context = resolvedContext;
				return createZeroCoinThunk(resolvedContext.coinType);
			},
		});

		expect(tx.getData().commands).toHaveLength(2);
		expect(context!).toBeDefined();
		expect(context!.betCoin).toBeTypeOf('function');
		expect(context!.owner).toBe(normalizeSuiAddress('0xabc'));
		expect(context!.coinType).toBe(normalizeStructTag('0x2::sui::SUI'));
		expect(context!.stake).toBe(1000n);
		expect(context!.cashStake).toBe(2500n);
		expect(context!.betCount).toBe(3n);
		expect(context!.priceInfoObjectId).toBe(TEST_CONFIG.coins.sui.priceInfoObjectId);
		expect(context!.metadata).toEqual({
			keys: ['partner', 'label'],
			values: [Array.from(fromHex(partner)), encodeUtf8('vip')],
		});
	});

	it.each([-1, 0.5, Number.MAX_SAFE_INTEGER + 1])('rejects invalid cash stake %s', (cashStake) => {
		const buildRewardCoin =
			vi.fn<Parameters<typeof buildSharedStandardGameBetTransaction>[0]['buildRewardCoin']>();
		expect(() =>
			buildSharedStandardGameBetTransaction({
				config: TEST_CONFIG,
				owner: '0xabc',
				coinType: '0x2::sui::SUI',
				stake: 1000,
				cashStake,
				buildRewardCoin,
			}),
		).toThrow(RangeError);
		expect(buildRewardCoin).not.toHaveBeenCalled();
	});

	it('passes the cash stake and optional useGasCoin to Mysten coin intents', async ({
		onTestFinished,
	}) => {
		onTestFinished(() => {
			vi.doUnmock('@mysten/sui/transactions');
			vi.resetModules();
		});
		const coinWithBalanceMock = vi.fn<
			({ type }: { type: string }) => ReturnType<typeof createZeroCoinThunk>
		>(({ type }) => createZeroCoinThunk(type));
		vi.resetModules();
		vi.doMock('@mysten/sui/transactions', async (importOriginal) => {
			const actual = await importOriginal<typeof SuiTransactions>();
			return {
				...actual,
				coinWithBalance: coinWithBalanceMock,
			};
		});

		const { buildSharedStandardGameBetTransaction: buildWithMock } =
			await import('../../../src/transactions/shared.js');

		buildWithMock({
			config: TEST_CONFIG,
			owner: '0xabc',
			coinType: '0x2::sui::SUI',
			stake: 1000,
			buildRewardCoin: (resolvedContext) => {
				return createZeroCoinThunk(resolvedContext.coinType);
			},
		});

		expect(coinWithBalanceMock).toHaveBeenLastCalledWith({
			type: normalizeStructTag('0x2::sui::SUI'),
			balance: 1000n,
			useGasCoin: undefined,
		});

		buildWithMock({
			config: TEST_CONFIG,
			owner: '0xabc',
			coinType: '0x2::sui::SUI',
			stake: 1000,
			cashStake: 0,
			useGasCoin: false,
			buildRewardCoin: (resolvedContext) => {
				expect(resolvedContext.stake).toBe(1000n);
				expect(resolvedContext.cashStake).toBe(0n);
				return createZeroCoinThunk(resolvedContext.coinType);
			},
		});

		expect(coinWithBalanceMock).toHaveBeenLastCalledWith({
			type: normalizeStructTag('0x2::sui::SUI'),
			balance: 0n,
			useGasCoin: false,
		});
	});

	it('warns and skips reserved metadata keys', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

		buildSharedStandardGameBetTransaction({
			config: TEST_CONFIG,
			owner: '0x123',
			coinType: '0x2::sui::SUI',
			stake: 1000,
			metadata: {
				referrer: '0x123',
				partner: 'manual',
				label: 'vip',
			},
			buildRewardCoin: (resolvedContext) => {
				expect(resolvedContext.metadata).toEqual({
					keys: ['label'],
					values: [encodeUtf8('vip')],
				});
				return createZeroCoinThunk(resolvedContext.coinType);
			},
		});

		expect(warn).toHaveBeenCalledTimes(2);
		expect(warn).toHaveBeenNthCalledWith(
			1,
			'Metadata key "referrer" is reserved and will be ignored when parsing metadata.',
		);
		expect(warn).toHaveBeenNthCalledWith(
			2,
			'Metadata key "partner" is reserved and will be ignored when parsing metadata.',
		);
		warn.mockRestore();
	});

	it('encodes wallet addresses in non-reserved metadata values', () => {
		const accountManager = normalizeSuiAddress('0x456');

		buildSharedStandardGameBetTransaction({
			config: TEST_CONFIG,
			owner: '0x123',
			coinType: '0x2::sui::SUI',
			stake: 1000,
			metadata: {
				accountManager,
				label: 'vip',
			},
			buildRewardCoin: (resolvedContext) => {
				expect(resolvedContext.metadata).toEqual({
					keys: ['accountManager', 'label'],
					values: [Array.from(fromHex(accountManager)), encodeUtf8('vip')],
				});
				return createZeroCoinThunk(resolvedContext.coinType);
			},
		});
	});
});
