// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Transaction } from '@mysten/sui/transactions';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSugarClient } from '../../../src/runtime/client.js';
import { assertSessionGameTransaction } from '../../../src/tools/handlers/games.js';
import {
	buildCoinflipTransactionTool,
	buildKenoTransactionTool,
	buildLimboTransactionTool,
	buildPlinkoTransactionTool,
	buildPvpCoinflipCancelTransactionTool,
	buildPvpCoinflipCreateTransactionTool,
	buildPvpCoinflipJoinTransactionTool,
	buildRangeTransactionTool,
	buildSoccerTransactionTool,
	buildWheelTransactionTool,
} from '../../../src/tools/handlers/index.js';
import { getSugarPackageId } from '../../../src/tools/handlers/shared.js';
import { getBuildResult, getReadOnlyPlan } from '../../result-assertions.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const owner = testAddress('a');
const gameId = testAddress('b');
const { config: testConfig } = createSugarClient({
	network: 'testnet',
	config: { packageIds: { coinflip: testAddress('d'), pvpCoinflip: testAddress('e') } },
});

function createMoveCallTransaction(packageId: string, module: string): Transaction {
	const transaction = new Transaction();
	transaction.moveCall({ target: `${packageId}::${module}::test_action` });
	return transaction;
}

const buildTransactionBytes = vi.fn<Transaction['build']>();
beforeEach(() => {
	buildTransactionBytes.mockReset().mockResolvedValue(new Uint8Array([1]));
	vi.spyOn(Transaction.prototype, 'build').mockImplementation(buildTransactionBytes);
});

describe('game transaction tools', () => {
	it.each([{ config: {} }, { providerUrl: 'https://example.test' }])(
		'rejects session overrides before wallet access or network activity',
		async (override) => {
			await expect(
				buildCoinflipTransactionTool({
					side: 'heads',
					stake: '1',
					mode: 'execute',
					executionWallet: 'session',
					...override,
				}),
			).rejects.toThrow(/configuration/u);
		},
	);
	it('accepts one MoveCall to the selected game package and module', () => {
		const packageId = getSugarPackageId({ config: testConfig, pkg: 'coinflip' });

		expect(() => {
			assertSessionGameTransaction({
				transaction: createMoveCallTransaction(packageId, 'coinflip'),
				config: testConfig,
				game: 'coinflip',
			});
		}).not.toThrow();
	});

	it('rejects transactions without exactly one MoveCall', () => {
		const noCalls = new Transaction();
		const packageId = getSugarPackageId({ config: testConfig, pkg: 'coinflip' });
		const multipleCalls = createMoveCallTransaction(packageId, 'coinflip');
		multipleCalls.moveCall({
			target: `${packageId}::coinflip::another_action`,
		});

		expect(() => {
			assertSessionGameTransaction({ transaction: noCalls, config: testConfig, game: 'coinflip' });
		}).toThrow(/one verified Sugar game action/u);
		expect(() => {
			assertSessionGameTransaction({
				transaction: multipleCalls,
				config: testConfig,
				game: 'coinflip',
			});
		}).toThrow(/one verified Sugar game action/u);
	});

	it('rejects a MoveCall to another package or module', () => {
		expect(() => {
			assertSessionGameTransaction({
				transaction: createMoveCallTransaction(testAddress('c'), 'coinflip'),
				config: testConfig,
				game: 'coinflip',
			});
		}).toThrow(/outside the trusted Sugar game package/u);
		expect(() => {
			assertSessionGameTransaction({
				transaction: createMoveCallTransaction(
					getSugarPackageId({ config: testConfig, pkg: 'coinflip' }),
					'keno',
				),
				config: testConfig,
				game: 'coinflip',
			});
		}).toThrow(/outside the trusted Sugar game package/u);
	});

	it('derives the PvP Coinflip module name from the game id', () => {
		expect(() => {
			assertSessionGameTransaction({
				transaction: createMoveCallTransaction(
					getSugarPackageId({ config: testConfig, pkg: 'pvp-coinflip' }),
					'pvp_coinflip',
				),
				config: testConfig,
				game: 'pvp-coinflip',
			});
		}).not.toThrow();
	});

	it.each([
		['coinflip', () => buildCoinflipTransactionTool({ mode: 'read-only', side: 'heads' })],
		['keno', () => buildKenoTransactionTool({ mode: 'read-only', configId: 0, picks: [1, 2] })],
		['limbo', () => buildLimboTransactionTool({ mode: 'read-only', targetMultiplier: 2 })],
		['plinko', () => buildPlinkoTransactionTool({ mode: 'read-only', configId: 0 })],
		['wheel', () => buildWheelTransactionTool({ mode: 'read-only', configId: 0 })],
		[
			'range',
			() =>
				buildRangeTransactionTool({
					mode: 'read-only',
					leftPoint: 0.1,
					rightPoint: 0.4,
				}),
		],
		[
			'soccer',
			() =>
				buildSoccerTransactionTool({
					mode: 'read-only',
					configId: 0,
					countryId: 0,
					shotZoneId: 0,
				}),
		],
		[
			'pvp create',
			() =>
				buildPvpCoinflipCreateTransactionTool({
					mode: 'read-only',
					creatorSide: 'heads',
				}),
		],
		[
			'pvp join',
			() =>
				buildPvpCoinflipJoinTransactionTool({
					mode: 'read-only',
					gameId,
				}),
		],
		[
			'pvp cancel',
			() =>
				buildPvpCoinflipCancelTransactionTool({
					mode: 'read-only',
					gameId,
				}),
		],
	])('returns a read-only plan for %s', async (_name, run) => {
		const result = await run();
		const content = getReadOnlyPlan(result.structuredContent);

		expect(content.mode).toBe('read-only');
		expect(content.network).toBe('testnet');
		expect(content.plan.target).toMatch(/^(?:0x|@suigar\/).*::/u);
		expect(result.content[0].text).toContain('"read-only"');
	});

	it('returns serialized base64 bytes and summary for an SDK-backed build', async () => {
		buildTransactionBytes.mockResolvedValue(new Uint8Array([1, 2, 3, 4]));

		const result = await buildCoinflipTransactionTool({
			mode: 'build',
			owner,
			stake: 1_000,
			cashStake: 1_200,
			side: 'heads',
		});
		const content = getBuildResult(result.structuredContent);

		expect(content.mode).toBe('build');
		expect(content.network).toBe('testnet');
		expect(content.transactionBytesBase64).toBe('AQIDBA==');
		expect(content.summary.game).toBe('coinflip');
		expect(content.summary.stake).toBe('1000000000000');
		expect(content.summary.stakeDisplay).toBe('1000');
		expect(content.summary.cashStake).toBe('1200000000000');
		expect(content.summary.cashStakeDisplay).toBe('1200');
		expect(content.summary.coinDecimals).toBe(9);
		expect(content.summary.gameInputs).toEqual({ side: 'heads' });
		expect(content.summary).not.toHaveProperty('action');
		expect(buildTransactionBytes).toHaveBeenCalledOnce();
	});

	it.each([
		{ asset: 'usdc', decimals: 6, baseUnits: 1_500_000n },
		{ asset: 'sui', decimals: 9, baseUnits: 1_500_000_000n },
	] as const)(
		'enforces maxStake in $asset at the base-unit boundary',
		async ({ asset, decimals, baseUnits }) => {
			const { client } = createSugarClient({ network: 'testnet' });
			const coinType = testConfig.sdk.coins[asset].coinType;
			const input = {
				mode: 'build',
				network: 'testnet',
				owner,
				gameId,
				coinType,
				maxStake: '1.5',
			} as const;
			const readGame = vi.spyOn(client.sugar.bcs.PvPCoinflipGame, 'get');
			const lobby = vi.mocked(readGame, { partial: true, deep: true });
			try {
				lobby.mockResolvedValue({
					type: `0x42::pvp_coinflip::Game<${coinType}>`,
					json: { stake_per_player: String(baseUnits + 1n) },
				});
				await expect(buildPvpCoinflipJoinTransactionTool(input)).rejects.toThrow(
					'exceeds maxStake',
				);
				expect(buildTransactionBytes).not.toHaveBeenCalled();

				lobby.mockResolvedValue({
					type: `0x42::pvp_coinflip::Game<${coinType}>`,
					json: { stake_per_player: String(baseUnits) },
				});
				const result = await buildPvpCoinflipJoinTransactionTool(input);
				expect(getBuildResult(result.structuredContent).summary).toMatchObject({
					stake: String(baseUnits),
					stakeDisplay: '1.5',
					coinDecimals: decimals,
				});
				expect(buildTransactionBytes).toHaveBeenCalledOnce();
			} finally {
				readGame.mockRestore();
			}
		},
	);
	it('requires a spending cap before preparing a session join', async () => {
		await expect(
			buildPvpCoinflipJoinTransactionTool({ mode: 'execute', executionWallet: 'session', gameId }),
		).rejects.toThrow('maxStake');
	});

	it('treats stake input as the selected coin currency amount', async () => {
		const result = await buildCoinflipTransactionTool({
			mode: 'build',
			owner,
			stake: 1,
			side: 'heads',
		});
		const content = getBuildResult(result.structuredContent);

		expect(content.summary.stake).toBe('1000000000');
		expect(content.summary.stakeDisplay).toBe('1');
	});

	it('formats the gas budget as MIST even when the wager coin has six decimals', async () => {
		const result = await buildCoinflipTransactionTool({
			mode: 'build',
			owner,
			stake: 1,
			side: 'heads',
			coinType:
				'0x47c67b9594069c32caa7a6e875ddf31d7fa52602dd22ccb9ebd8d3482aed76dc::test_usdc::TEST_USDC',
			gasBudget: 50_000_000,
		});
		const content = getBuildResult(result.structuredContent);

		expect(content.summary.coinDecimals).toBe(6);
		expect(content.summary.gasBudget).toBe('50000000');
		expect(content.summary.gasBudgetDisplay).toBe('0.05');
	});

	it('includes game-specific inputs in standard transaction summaries', async () => {
		const [keno, limbo, plinko, wheel, range, soccer] = await Promise.all([
			buildKenoTransactionTool({
				mode: 'build',
				owner,
				stake: 1,
				configId: 2,
				picks: [1, 7, 20],
			}),
			buildLimboTransactionTool({
				mode: 'build',
				owner,
				stake: 1,
				targetMultiplier: 2.5,
			}),
			buildPlinkoTransactionTool({
				mode: 'build',
				owner,
				stake: 1,
				configId: 3,
			}),
			buildWheelTransactionTool({
				mode: 'build',
				owner,
				stake: 1,
				configId: 4,
			}),
			buildRangeTransactionTool({
				mode: 'build',
				owner,
				stake: 1,
				leftPoint: 25,
				rightPoint: 75,
				outOfRange: true,
			}),
			buildSoccerTransactionTool({
				mode: 'build',
				owner,
				stake: 1,
				configId: 1,
				countryId: 2,
				shotZoneId: 3,
			}),
		]);

		expect(getBuildResult(keno.structuredContent).summary.gameInputs).toEqual({
			configId: 2,
			picks: [1, 7, 20],
		});
		expect(getBuildResult(limbo.structuredContent).summary.gameInputs).toEqual({
			targetMultiplier: 2.5,
		});
		expect(getBuildResult(plinko.structuredContent).summary.gameInputs).toEqual({
			configId: 3,
		});
		expect(getBuildResult(wheel.structuredContent).summary.gameInputs).toEqual({
			configId: 4,
		});
		expect(getBuildResult(range.structuredContent).summary.gameInputs).toEqual({
			leftPoint: 25,
			rightPoint: 75,
			outOfRange: true,
		});
		expect(getBuildResult(soccer.structuredContent).summary.gameInputs).toEqual({
			configId: 1,
			countryId: 2,
			shotZoneId: 3,
		});
	});

	it('throws actionable validation errors for missing build inputs', async () => {
		await expect(buildCoinflipTransactionTool({ mode: 'build', side: 'heads' })).rejects.toThrow(
			/stake/u,
		);
		await expect(
			buildCoinflipTransactionTool({
				mode: 'build',
				stake: 1_000,
				side: 'heads',
			}),
		).rejects.toThrow(/owner/u);
		await expect(
			buildCoinflipTransactionTool({ mode: 'build', owner, side: 'heads' }),
		).rejects.toThrow(/stake/u);
	});
});
