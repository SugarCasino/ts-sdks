// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs } from '@mysten/sui/bcs';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64 } from '@mysten/sui/utils';
import { assert, beforeEach, describe, expect, it, vi } from 'vitest';
import { SugarClient } from '@sugarcasino/sdk';
import { createSugarClient } from '../../../src/runtime/client.js';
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
import { kenoInputSchema } from '../../../src/tools/schemas/games.js';
import { mockOfflineBuild, resolvedPackage } from '../../offline-build.js';
import { getBuildResult, getReadOnlyPlan } from '../../result-assertions.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const owner = testAddress('a');
const gameId = testAddress('b');

const { config: testConfig } = createSugarClient({
	network: 'testnet',
	config: { packageIds: { coinflip: testAddress('d'), pvpCoinflip: testAddress('e') } },
});

let buildTransactionBytes: ReturnType<typeof mockOfflineBuild>;

beforeEach(() => {
	buildTransactionBytes = mockOfflineBuild();
});

describe('game transaction tools', () => {
	it('uses the Keno package override from parsed tool input in the plan', async () => {
		const keno = `0x${'a'.repeat(64)}`;
		const input = kenoInputSchema.parse({ mode: 'read-only', config: { packageIds: { keno } } });
		const result = await buildKenoTransactionTool(input);
		expect(getReadOnlyPlan(result.structuredContent).plan.target).toBe(`${keno}::keno::play_v2`);
	});

	it.each([
		{ executionWallet: 'session' as const, config: {} },
		{ executionWallet: 'session' as const, providerUrl: 'https://example.test' },
		{ executionWallet: 'connected' as const, config: {} },
		{ executionWallet: 'connected' as const, providerUrl: 'https://example.test' },
	])(
		'rejects execute overrides for the $executionWallet wallet before wallet access or network activity',
		async (override) => {
			await expect(
				buildCoinflipTransactionTool({
					side: 'heads',
					stake: '1',
					mode: 'execute',
					...override,
				}),
			).rejects.toThrow(/configuration/u);
		},
	);
	it.each([
		[
			'@suigar/coinflip::coinflip::play_v2',
			() => buildCoinflipTransactionTool({ mode: 'read-only', side: 'heads' }),
		],
		[
			'@suigar/keno::keno::play_v2',
			() => buildKenoTransactionTool({ mode: 'read-only', configId: 0, picks: [1, 2] }),
		],
		[
			'@suigar/limbo::limbo::play_v2',
			() => buildLimboTransactionTool({ mode: 'read-only', targetMultiplier: 2 }),
		],
		[
			'@suigar/plinko::plinko::play_v2',
			() => buildPlinkoTransactionTool({ mode: 'read-only', configId: 0 }),
		],
		[
			'@suigar/wheel::wheel::play_v2',
			() => buildWheelTransactionTool({ mode: 'read-only', configId: 0 }),
		],
		[
			'@suigar/range::range::play_v2',
			() =>
				buildRangeTransactionTool({
					mode: 'read-only',
					leftPoint: 0.1,
					rightPoint: 0.4,
				}),
		],
		[
			'@suigar/soccer::soccer::play_v2',
			() =>
				buildSoccerTransactionTool({
					mode: 'read-only',
					configId: 0,
					countryId: 0,
					shotZoneId: 0,
				}),
		],
		[
			'@suigar/pvp-coinflip::pvp_coinflip::create_game',
			() =>
				buildPvpCoinflipCreateTransactionTool({
					mode: 'read-only',
					creatorSide: 'heads',
				}),
		],
		[
			'@suigar/pvp-coinflip::pvp_coinflip::join_game_v2',
			() =>
				buildPvpCoinflipJoinTransactionTool({
					mode: 'read-only',
					gameId,
				}),
		],
		[
			'@suigar/pvp-coinflip::pvp_coinflip::cancel_game',
			() =>
				buildPvpCoinflipCancelTransactionTool({
					mode: 'read-only',
					gameId,
				}),
		],
	])('returns a read-only plan for %s', async (target, run) => {
		const result = await run();
		const content = getReadOnlyPlan(result.structuredContent);

		expect(content.mode).toBe('read-only');
		expect(content.network).toBe('testnet');
		expect(content.plan.target).toBe(target);
		expect(result.content[0].text).toContain('"read-only"');
	});

	describe('Keno bet count', () => {
		const coinType = testConfig.sdk.coins.usdc.coinType;
		const input = { owner, coinType, stake: '1', configId: 7, picks: [1] };
		const board = {
			board_size: 20,
			draw_count: 5,
			min_picks: 1,
			max_picks: 5,
			paytable: [],
			min_stake: '1',
			max_stake: '10000000',
			max_payout: '100000000',
			min_rtp: 0.9,
			max_rtp: 1,
			is_playable: true,
		};
		function mockBoards() {
			return vi.spyOn(SugarClient.prototype, 'getGameParameters').mockResolvedValue({
				id: gameId,
				min_stake: '1',
				max_stake: '10000000',
				configs: {
					contents: [
						{ key: 0, value: { ...board, max_number_of_games: '9' } },
						{ key: 7, value: { ...board, max_number_of_games: '3' } },
					],
				},
			});
		}
		it('allows the exact maximum for the selected coin and board', async () => {
			const lookup = mockBoards();
			const result = await buildKenoTransactionTool({ ...input, betCount: '3' });
			expect(lookup).toHaveBeenCalledExactlyOnceWith({ game: 'keno', coinType });
			expect(getBuildResult(result.structuredContent).mode).toBe('build');
			expect(getBuildResult(result.structuredContent).summary.betCount).toBe('3');
		});

		it.each(['build', 'dry-run', 'execute'] as const)(
			'rejects one above the selected board maximum before %s',
			async (mode) => {
				mockBoards();
				await expect(buildKenoTransactionTool({ ...input, mode, betCount: 4 })).rejects.toThrow(
					/cannot exceed 3 games/u,
				);
				expect(buildTransactionBytes).not.toHaveBeenCalled();
			},
		);

		it('rejects an unknown board for an explicit count', async () => {
			mockBoards();
			await expect(
				buildKenoTransactionTool({ ...input, configId: 8, betCount: 1 }),
			).rejects.toThrow(/Unknown Keno configId 8/u);
		});

		it('skips the lookup for an omitted count and for a read-only plan', async () => {
			const lookup = mockBoards();
			await buildKenoTransactionTool(input);
			await buildKenoTransactionTool({ ...input, mode: 'read-only', betCount: 4 });
			expect(lookup).not.toHaveBeenCalled();
		});
	});

	it('returns serialized base64 bytes and summary for an SDK-backed build', async () => {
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
		assert(content.transactionBytesBase64 != null);
		const data = Transaction.from(content.transactionBytesBase64).getData();
		expect(data.sender).toBe(owner);
		const u64Inputs = data.inputs
			.map((input) => input.Pure?.bytes)
			.filter((bytes) => typeof bytes === 'string')
			.map((bytes) => fromBase64(bytes))
			.filter((bytes) => bytes.length === 8)
			.map((bytes) => bcs.u64().parse(bytes));
		expect(u64Inputs).toEqual(expect.arrayContaining(['1000000000000', '1200000000000']));
		expect(content.summary.sender).toBe(data.sender);
		expect(content.summary.commandCount).toBe(data.commands.length);
		expect(content.summary.commands).toContainEqual(
			expect.objectContaining({ target: resolvedPackage + '::coinflip::play_v2' }),
		);
		expect(content.summary.game).toBe('coinflip');
		expect(content.summary.stake).toBe('1000000000000');
		expect(content.summary.stakeDisplay).toBe('1000');
		expect(content.summary.cashStake).toBe('1200000000000');
		expect(content.summary.cashStakeDisplay).toBe('1200');
		expect(content.summary.betCount).toBe('1');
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
