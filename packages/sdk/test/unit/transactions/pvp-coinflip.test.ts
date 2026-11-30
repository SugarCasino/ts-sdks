// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction } from '@mysten/sui/transactions';
import { fromHex, normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import { describe, expect, it, vi } from 'vitest';
import { buildPvPCoinflipTransaction } from '../../../src/transactions/pvp-coinflip.js';
import { createContractCallMock, encodeUtf8, getFirstMockArg, TEST_CONFIG } from '../../utils.js';
import {
	createUnusedContractCallMock,
	getMoveCall,
	loadTransactionModuleWithMock,
} from './utils.js';

describe('pvp coinflip transaction builder', () => {
	it('builds create and cancel transactions with configured package overrides', () => {
		const createTx = buildPvPCoinflipTransaction({
			action: 'create',
			owner: '0x123',
			coinType: '0x2::sui::SUI',
			stake: 1_000,
			side: 'tails',
			isPrivate: true,
			config: TEST_CONFIG,
		});
		const cancelTx = buildPvPCoinflipTransaction({
			action: 'cancel',
			owner: '0x123',
			coinType: '0x2::sui::SUI',
			gameId: '0x999',
			config: TEST_CONFIG,
		});

		const createData = createTx.getData();
		const cancelData = cancelTx.getData();

		expect(createData.sender).toBe(normalizeSuiAddress('0x123'));
		expect(cancelData.sender).toBe(normalizeSuiAddress('0x123'));
		expect(createData.commands[1]?.$kind).toBe('MoveCall');
		expect(cancelData.commands[0]?.$kind).toBe('MoveCall');
		expect(getMoveCall(createData, 1).package).toBe(
			normalizeSuiAddress(TEST_CONFIG.packageIds.pvpCoinflip),
		);
		expect(getMoveCall(cancelData, 0).package).toBe(
			normalizeSuiAddress(TEST_CONFIG.packageIds.pvpCoinflip),
		);
	});

	it('passes create action arguments into the generated helper', async () => {
		const createGame = createContractCallMock();
		const { buildPvPCoinflipTransaction: buildPvPCoinflipTransactionWithMock } =
			await loadTransactionModuleWithMock<{
				buildPvPCoinflipTransaction: typeof buildPvPCoinflipTransaction;
			}>(
				'../../../src/contracts/pvp-coinflip/pvp_coinflip.js',
				{
					createGame,
					joinGameV2: createUnusedContractCallMock(),
					cancelGame: createUnusedContractCallMock(),
				},
				'../../../src/transactions/pvp-coinflip.js',
			);
		const partner = normalizeSuiAddress('0x456');

		buildPvPCoinflipTransactionWithMock({
			action: 'create',
			owner: '0x123',
			coinType: '0x2::sui::SUI',
			stake: 1000,
			side: 'tails',
			isPrivate: true,
			metadata: { label: 'vip' },
			partner,
			config: TEST_CONFIG,
		});

		const options = getFirstMockArg(createGame);
		expect(options.package).toBe(TEST_CONFIG.packageIds.pvpCoinflip);
		expect(options.typeArguments).toEqual([normalizeStructTag('0x2::sui::SUI')]);
		expect(options.arguments[0]).toBe(TEST_CONFIG.objectIds.sweetHouse);
		expect(options.arguments[2]).toBe(true);
		expect(options.arguments[3]).toBe(true);
		expect(options.arguments[4]).toEqual(['partner', 'label']);
		expect(options.arguments[5]).toEqual([Array.from(fromHex(partner)), encodeUtf8('vip')]);
	});

	it.each([
		{ asset: 'sui', maxStake: 1000n, limit: 1000n },
		{ asset: 'usdc', maxStake: 1_500_000n, limit: 1_500_000n },
		{ asset: 'usdc', maxStake: 1.5, limit: 1_500_000n },
		{ asset: 'sui', maxStake: 1.5, limit: 1_500_000_000n },
		{ asset: 'sui', maxStake: 1e-9, limit: 1n },
	] as const)(
		'caps a $asset join at $limit base units with maxStake=$maxStake',
		async ({ asset, maxStake, limit }) => {
			const coinType = TEST_CONFIG.coins[asset].coinType;
			const type = `0x42::pvp_coinflip::Game<${coinType}>`;
			const joinGameV2 = createContractCallMock();
			const getGame = vi
				.fn<() => Promise<{ type: string; json: { stake_per_player: bigint } }>>()
				.mockResolvedValue({
					type,
					json: {
						stake_per_player: limit,
					},
				});
			const { buildPvPCoinflipTransaction: buildPvPCoinflipTransactionWithMock } =
				await loadTransactionModuleWithMock<{
					buildPvPCoinflipTransaction: typeof buildPvPCoinflipTransaction;
				}>(
					'../../../src/contracts/pvp-coinflip/pvp_coinflip.js',
					{
						createGame: createUnusedContractCallMock(),
						joinGameV2,
						cancelGame: createUnusedContractCallMock(),
						Game: {
							get: getGame,
						},
					},
					'../../../src/transactions/pvp-coinflip.js',
				);
			const partner = normalizeSuiAddress('0x456');
			const client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://sui.test' });

			buildPvPCoinflipTransactionWithMock({
				action: 'join',
				maxStake,
				owner: '0x123',
				coinType,
				gameId: '0x999',
				client,
				metadata: { label: 'vip' },
				partner,
				config: TEST_CONFIG,
			});

			const options = getFirstMockArg(joinGameV2);
			expect(options.package).toBe(TEST_CONFIG.packageIds.pvpCoinflip);
			expect(options.arguments[0]).toBe('0x999');
			expect(options.arguments[1]).toBe(TEST_CONFIG.objectIds.sweetHouse);
			expect(options.arguments[3]).toEqual(['partner', 'label']);
			expect(options.arguments[4]).toEqual([Array.from(fromHex(partner)), encodeUtf8('vip')]);
			expect(options.arguments[5]).toBe(TEST_CONFIG.coins[asset].priceInfoObjectId);
			const resolveStake = options.arguments[2];
			expect.assert(typeof resolveStake === 'function');
			await Reflect.apply(resolveStake, undefined, [new Transaction()]);
			getGame.mockResolvedValueOnce({ type, json: { stake_per_player: limit + 1n } });
			await expect(Reflect.apply(resolveStake, undefined, [new Transaction()])).rejects.toThrow(
				'spending limit',
			);
			getGame.mockResolvedValueOnce({
				type: `0x42::pvp_coinflip::Game<0x99::other::OTHER>`,
				json: { stake_per_player: limit },
			});
			await expect(Reflect.apply(resolveStake, undefined, [new Transaction()])).rejects.toThrow(
				'lobby currency',
			);
			expect(getGame).toHaveBeenCalledWith({
				client,
				objectId: '0x999',
			});
		},
	);

	it('passes cancel action arguments into the generated helper', async () => {
		const cancelGame = createContractCallMock();
		const { buildPvPCoinflipTransaction: buildPvPCoinflipTransactionWithMock } =
			await loadTransactionModuleWithMock<{
				buildPvPCoinflipTransaction: typeof buildPvPCoinflipTransaction;
			}>(
				'../../../src/contracts/pvp-coinflip/pvp_coinflip.js',
				{
					createGame: createUnusedContractCallMock(),
					joinGameV2: createUnusedContractCallMock(),
					cancelGame,
				},
				'../../../src/transactions/pvp-coinflip.js',
			);

		buildPvPCoinflipTransactionWithMock({
			action: 'cancel',
			owner: '0x123',
			coinType: '0x2::sui::SUI',
			gameId: '0x999',
			config: TEST_CONFIG,
		});

		const options = getFirstMockArg(cancelGame);
		expect(options.package).toBe(TEST_CONFIG.packageIds.pvpCoinflip);
		expect(options.arguments).toEqual(['0x999', TEST_CONFIG.objectIds.sweetHouse]);
	});
});
