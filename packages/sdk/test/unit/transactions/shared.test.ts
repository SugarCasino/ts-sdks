// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type * as SuiTransactions from '@mysten/sui/transactions';
import { fromHex, normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import { describe, expect, it, vi } from 'vitest';
import {
	buildSharedStandardGameBetTransaction,
	createBaseTransaction,
} from '../../../src/transactions/shared.js';
import { encodeUtf8, getFirstMockArg, TEST_CONFIG } from '../../utils.js';
import { createZeroCoinThunk } from './utils.js';

type PlayOptions = { package?: string; typeArguments: [string]; arguments: Array<unknown> };

function createPlayMock() {
	return vi.fn<(options: PlayOptions) => ReturnType<typeof createZeroCoinThunk>>((options) =>
		createZeroCoinThunk(options.typeArguments[0]),
	);
}

describe('shared transaction helpers', () => {
	it('accepts an explicit undefined partner and metadata without changing the wager', () => {
		const play = createPlayMock();
		const tx = buildSharedStandardGameBetTransaction(
			{
				config: TEST_CONFIG,
				owner: '0xabc',
				coinType: '0x2::sui::SUI',
				stake: 1000,
				partner: undefined,
				metadata: undefined,
				betCount: undefined,
				cashStake: undefined,
			},
			'coinflip',
			play,
			undefined,
			[],
		);

		const options = getFirstMockArg(play);
		expect(options).not.toHaveProperty('package');
		expect(options.arguments[1]).toBe(1000n);
		expect(options.arguments.slice(3)).toEqual([
			1n,
			[],
			[],
			TEST_CONFIG.coins.sui.priceInfoObjectId,
		]);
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

	it('passes resolved bet arguments around the game arguments to the play helper', () => {
		const play = createPlayMock();
		const partner = normalizeSuiAddress('0x123');
		const tx = buildSharedStandardGameBetTransaction(
			{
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
			},
			'coinflip',
			play,
			TEST_CONFIG.packageIds.coinflip,
			[true, 7],
		);

		const options = getFirstMockArg(play);
		expect(tx.getData().commands).toHaveLength(2);
		expect(tx.getData().sender).toBe(normalizeSuiAddress('0xabc'));
		expect(options.package).toBe(TEST_CONFIG.packageIds.coinflip);
		expect(options.typeArguments).toEqual([normalizeStructTag('0x2::sui::SUI')]);
		expect(options.arguments[0]).toBe(TEST_CONFIG.objectIds.sweetHouse);
		expect(options.arguments[1]).toBe(1000n);
		expect(options.arguments[2]).toBeTypeOf('function');
		expect(options.arguments.slice(3)).toEqual([
			3n,
			true,
			7,
			['partner', 'label'],
			[Array.from(fromHex(partner)), encodeUtf8('vip')],
			TEST_CONFIG.coins.sui.priceInfoObjectId,
		]);
	});

	it.each([-1, 0.5, Number.MAX_SAFE_INTEGER + 1])('rejects invalid cash stake %s', (cashStake) => {
		const play = createPlayMock();
		expect(() =>
			buildSharedStandardGameBetTransaction(
				{
					config: TEST_CONFIG,
					owner: '0xabc',
					coinType: '0x2::sui::SUI',
					stake: 1000,
					cashStake,
				},
				'coinflip',
				play,
				undefined,
				[],
			),
		).toThrow(RangeError);
		expect(play).not.toHaveBeenCalled();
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
		const play = createPlayMock();

		buildWithMock(
			{
				config: TEST_CONFIG,
				owner: '0xabc',
				coinType: '0x2::sui::SUI',
				stake: 1000,
			},
			'coinflip',
			play,
			undefined,
			[],
		);

		expect(coinWithBalanceMock).toHaveBeenLastCalledWith({
			type: normalizeStructTag('0x2::sui::SUI'),
			balance: 1000n,
			useGasCoin: undefined,
		});

		buildWithMock(
			{
				config: TEST_CONFIG,
				owner: '0xabc',
				coinType: '0x2::sui::SUI',
				stake: 1000,
				cashStake: 0,
				useGasCoin: false,
			},
			'coinflip',
			play,
			undefined,
			[],
		);

		expect(play.mock.lastCall?.[0].arguments[1]).toBe(1000n);
		expect(coinWithBalanceMock).toHaveBeenLastCalledWith({
			type: normalizeStructTag('0x2::sui::SUI'),
			balance: 0n,
			useGasCoin: false,
		});
	});

	it('warns and skips reserved metadata keys', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const play = createPlayMock();

		buildSharedStandardGameBetTransaction(
			{
				config: TEST_CONFIG,
				owner: '0x123',
				coinType: '0x2::sui::SUI',
				stake: 1000,
				metadata: {
					referrer: '0x123',
					partner: 'manual',
					label: 'vip',
				},
			},
			'coinflip',
			play,
			undefined,
			[],
		);

		expect(getFirstMockArg(play).arguments.slice(4, 6)).toEqual([['label'], [encodeUtf8('vip')]]);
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
		const play = createPlayMock();

		buildSharedStandardGameBetTransaction(
			{
				config: TEST_CONFIG,
				owner: '0x123',
				coinType: '0x2::sui::SUI',
				stake: 1000,
				metadata: {
					accountManager,
					label: 'vip',
				},
			},
			'coinflip',
			play,
			undefined,
			[],
		);

		expect(getFirstMockArg(play).arguments.slice(4, 6)).toEqual([
			['accountManager', 'label'],
			[Array.from(fromHex(accountManager)), encodeUtf8('vip')],
		]);
	});

	it.each([
		{ value: '42', text: '42' },
		{ value: 42, text: '42' },
		{ value: '10', text: '10' },
		{ value: '0x10', text: '0x10' },
		{ value: 'abcd', text: 'abcd' },
		{ value: 16n, text: '16' },
	])('encodes non-address metadata $value as UTF-8 text', ({ value, text }) => {
		const play = createPlayMock();

		buildSharedStandardGameBetTransaction(
			{
				config: TEST_CONFIG,
				owner: '0x123',
				coinType: '0x2::sui::SUI',
				stake: 1000,
				metadata: { value },
			},
			'coinflip',
			play,
			undefined,
			[],
		);

		expect(getFirstMockArg(play).arguments[5]).toEqual([encodeUtf8(text)]);
	});
});
