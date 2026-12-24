// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Transaction } from '@mysten/sui/transactions';
import { fromHex, normalizeSuiAddress, SUI_TYPE_ARG } from '@mysten/sui/utils';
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
		const tx = buildSharedStandardGameBetTransaction({
			options: {
				config: TEST_CONFIG,
				owner: '0xabc',
				coinType: SUI_TYPE_ARG,
				stake: 1000,
				partner: undefined,
				metadata: undefined,
				betCount: undefined,
				cashStake: undefined,
			},
			play,
			playWithSession: createPlayMock(),
			packageId: undefined,
			gameArgs: [],
		});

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
		const tx = buildSharedStandardGameBetTransaction({
			options: {
				config: TEST_CONFIG,
				owner: '0xabc',
				coinType: SUI_TYPE_ARG,
				stake: 1000,
				cashStake: 2500,
				betCount: 3,
				metadata: {
					label: 'vip',
				},
				partner,
				useGasCoin: false,
			},
			play,
			playWithSession: createPlayMock(),
			packageId: TEST_CONFIG.packageIds.coinflip,
			gameArgs: [true, 7],
		});

		const options = getFirstMockArg(play);
		// The stake coin intent, the play call and the reward transfer.
		expect(tx.getData().commands).toHaveLength(3);
		expect(tx.getData().commands[0]?.$Intent?.name).toBe('CoinWithBalance');
		expect(tx.getData().sender).toBe(normalizeSuiAddress('0xabc'));
		expect(options.package).toBe(TEST_CONFIG.packageIds.coinflip);
		expect(options.typeArguments).toEqual([SUI_TYPE_ARG]);
		expect(options.arguments[0]).toBe(TEST_CONFIG.objectIds.sweetHouse);
		expect(options.arguments[1]).toBe(1000n);
		expect(options.arguments[2]).toMatchObject({ $kind: 'Result', Result: 0 });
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
			buildSharedStandardGameBetTransaction({
				options: {
					config: TEST_CONFIG,
					owner: '0xabc',
					coinType: SUI_TYPE_ARG,
					stake: 1000,
					cashStake,
				},
				play,
				playWithSession: createPlayMock(),
				packageId: undefined,
				gameArgs: [],
			}),
		).toThrow(RangeError);
		expect(play).not.toHaveBeenCalled();
	});

	it('passes the cash stake and optional useGasCoin to Mysten coin intents', () => {
		const coin = vi.spyOn(Transaction.prototype, 'coin');
		const play = createPlayMock();

		buildSharedStandardGameBetTransaction({
			options: {
				config: TEST_CONFIG,
				owner: '0xabc',
				coinType: SUI_TYPE_ARG,
				stake: 1000,
			},
			play,
			playWithSession: createPlayMock(),
			packageId: undefined,
			gameArgs: [],
		});

		expect(coin).toHaveBeenLastCalledWith({
			type: SUI_TYPE_ARG,
			balance: 1000n,
			useGasCoin: undefined,
		});

		buildSharedStandardGameBetTransaction({
			options: {
				config: TEST_CONFIG,
				owner: '0xabc',
				coinType: SUI_TYPE_ARG,
				stake: 1000,
				cashStake: 0,
				useGasCoin: false,
			},
			play,
			playWithSession: createPlayMock(),
			packageId: undefined,
			gameArgs: [],
		});

		expect(play.mock.lastCall?.[0].arguments[1]).toBe(1000n);
		expect(coin).toHaveBeenLastCalledWith({
			type: SUI_TYPE_ARG,
			balance: 0n,
			useGasCoin: false,
		});
	});

	it('warns and skips reserved metadata keys', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const play = createPlayMock();

		buildSharedStandardGameBetTransaction({
			options: {
				config: TEST_CONFIG,
				owner: '0x123',
				coinType: SUI_TYPE_ARG,
				stake: 1000,
				metadata: {
					referrer: '0x123',
					partner: 'manual',
					label: 'vip',
				},
			},
			play,
			playWithSession: createPlayMock(),
			packageId: undefined,
			gameArgs: [],
		});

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

		buildSharedStandardGameBetTransaction({
			options: {
				config: TEST_CONFIG,
				owner: '0x123',
				coinType: SUI_TYPE_ARG,
				stake: 1000,
				metadata: {
					accountManager,
					label: 'vip',
				},
			},
			play,
			playWithSession: createPlayMock(),
			packageId: undefined,
			gameArgs: [],
		});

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

		buildSharedStandardGameBetTransaction({
			options: {
				config: TEST_CONFIG,
				owner: '0x123',
				coinType: SUI_TYPE_ARG,
				stake: 1000,
				metadata: { value },
			},
			play,
			playWithSession: createPlayMock(),
			packageId: undefined,
			gameArgs: [],
		});

		expect(getFirstMockArg(play).arguments[5]).toEqual([encodeUtf8(text)]);
	});
});
