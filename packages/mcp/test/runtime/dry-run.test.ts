// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SuiClientTypes } from '@mysten/sui/client';
import { assert, describe, expect, it } from 'vitest';
import { createSugarClient } from '../../src/runtime/client.js';
import { extractDryRunErrors, summarizeDryRun, toJsonValue } from '../../src/runtime/dry-run.js';
import type { RawDryRunResult } from '../../src/runtime/types.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const owner = testAddress('a');
const packageId = testAddress('b');
const gamePackageId = testAddress('c');

const transactionDefaults: NonNullable<RawDryRunResult['Transaction']> = {
	digest: 'simulation-digest',
	sender: owner,
	signatures: [],
	epoch: null,
	timestampMs: null,
	checkpoint: null,
	status: { success: true, error: null },
	balanceChanges: [],
	events: [],
	objectTypes: undefined,
	transaction: undefined,
	bcs: undefined,
	effects: {
		bcs: null,
		version: 2,
		status: { success: true, error: null },
		gasUsed: {
			computationCost: '0',
			storageCost: '0',
			storageRebate: '0',
			nonRefundableStorageFee: '0',
		},
		transactionDigest: 'simulation-digest',
		gasObject: null,
		eventsDigest: null,
		dependencies: [],
		lamportVersion: null,
		changedObjects: [],
		unchangedConsensusObjects: [],
		auxiliaryDataDigest: null,
	},
};

const eventDefaults = {
	packageId,
	module: 'coinflip',
	sender: owner,
	bcs: new Uint8Array(),
} satisfies Omit<SuiClientTypes.Event, 'eventType' | 'json'>;

describe('dry-run JSON conversion', () => {
	it('converts dry-run payloads into JSON-safe values', () => {
		expect(
			toJsonValue({
				bytes: new Uint8Array([7, 8, 9]),
				amount: 1n,
				invalidNumber: Number.POSITIVE_INFINITY,
				omitted: undefined,
				nested: [true, undefined, null],
			}),
		).toEqual({
			bytes: [7, 8, 9],
			amount: '1',
			invalidNumber: 'Infinity',
			omitted: null,
			nested: [true, null, null],
		});
	});
});

describe('dry-run errors', () => {
	it('extracts failed transaction errors from nested status fields', () => {
		const status: SuiClientTypes.ExecutionStatus = {
			success: false,
			error: { $kind: 'Unknown', Unknown: null, message: 'MoveAbort in coinflip::play' },
		};
		const dryRun = {
			$kind: 'FailedTransaction',
			commandResults: undefined,
			gasPaymentMocked: false,
			FailedTransaction: {
				...transactionDefaults,
				status,
				effects: { ...transactionDefaults.effects, status },
			},
		} satisfies RawDryRunResult;
		expect(extractDryRunErrors(dryRun)).toEqual(['MoveAbort in coinflip::play']);
	});

	it('deduplicates errors found on multiple dry-run branches', () => {
		const status: SuiClientTypes.ExecutionStatus = {
			success: false,
			error: { $kind: 'Unknown', Unknown: null, message: 'same error' },
		};
		const failedTransaction = {
			...transactionDefaults,
			status,
			message: 'same error',
			effects: {
				...transactionDefaults.effects,
				message: 'same error',
				status,
			},
		};
		const dryRun = {
			$kind: 'FailedTransaction',
			commandResults: undefined,
			gasPaymentMocked: false,
			FailedTransaction: failedTransaction,
		} satisfies RawDryRunResult;
		expect(extractDryRunErrors(dryRun)).toEqual(['same error']);
	});
});

describe('dry-run summaries', () => {
	it('preserves an own __proto__ game detail in both nested and flattened JSON', () => {
		const { client } = createSugarClient({ network: 'testnet' });
		const price = { is_negative: false, exp: { bits: 0 }, mant: 1 };
		const bcs = client.sugar.bcs.BetResultEvent.serialize({
			player: owner,
			coin_type: { name: '0x2::sui::SUI' },
			stake_amount: 1,
			outcome_amount: 2,
			unsafe_oracle_usd_coin_price: price,
			adjusted_oracle_usd_coin_price: price,
			game_details: {
				contents: [{ key: '__proto__', value: [...new TextEncoder().encode('custom value')] }],
			},
			metadata: { contents: [] },
		}).toBytes();
		const summary = summarizeDryRun({
			dryRun: {
				$kind: 'Transaction',
				commandResults: undefined,
				gasPaymentMocked: false,
				Transaction: {
					...transactionDefaults,
					events: [
						{
							...eventDefaults,
							eventType: `${packageId}::core::BetResultEvent<${gamePackageId}::coinflip::Game>`,
							bcs,
							json: null,
						},
					],
				},
			},
		});
		const fields = summary.events[0]?.fields;
		expect(JSON.stringify(fields?.['game_details'])).toBe('{"__proto__":"custom value"}');
		assert(fields);
		expect(Object.hasOwn(fields, '__proto__')).toBe(true);
		expect(fields?.['__proto__']).toBe('custom value');
	});

	it('summarizes successful dry-run gas, balance changes, and event amounts', () => {
		const dryRun = {
			$kind: 'Transaction',
			commandResults: undefined,
			gasPaymentMocked: false,
			Transaction: {
				...transactionDefaults,
				effects: {
					...transactionDefaults.effects,
					status: { success: true, error: null },
					gasUsed: {
						computationCost: '1120000',
						storageCost: '35476800',
						storageRebate: '26792964',
						nonRefundableStorageFee: '0',
					},
				},
				balanceChanges: [
					{
						address: owner,
						coinType: '0x2::sui::SUI',
						amount: '-9803836',
					},
				],
				events: [
					{
						...eventDefaults,
						eventType: `${packageId}::core::BetResultEvent<${gamePackageId}::coinflip::Game>`,
						json: {
							player_bet: 'heads',
							coin_outcome: 'heads',
							stake_amount: '1000000000',
							outcome_amount: '2000000000',
						},
					},
				],
			},
		} satisfies RawDryRunResult;

		const summary = summarizeDryRun({
			dryRun,
			context: {
				coinDecimals: 9,
			},
		});

		const mixed = summarizeDryRun({
			dryRun: {
				...dryRun,
				Transaction: {
					...dryRun.Transaction,
					balanceChanges: [
						...dryRun.Transaction.balanceChanges,
						{ address: owner, coinType: '0x3::usd::USD', amount: '1000000' },
						{ address: owner, coinType: '0x4::x::X', amount: '1000' },
					],
				},
			},
			context: { coinDecimals: 6 },
			coins: [{ coinType: '0x3::usd::USD', decimals: 6 }],
		});
		expect(mixed.balanceChanges.map((change) => change.amount.display)).toEqual([
			'-0.009803836',
			'1',
			'1000 base units',
		]);
		expect(summary).toMatchObject({
			success: true,
			error: null,
			gasUsed: {
				computation: {
					raw: '1120000',
					display: '0.00112',
				},
				storage: {
					raw: '35476800',
					display: '0.0354768',
				},
				rebate: {
					raw: '26792964',
					display: '0.026792964',
				},
				net: {
					raw: '-9803836',
					display: '-0.009803836',
				},
			},
			balanceChanges: [
				{
					address: owner,
					coinType: '0x2::sui::SUI',
					amount: {
						raw: '-9803836',
						display: '-0.009803836',
					},
				},
			],
			events: [
				{
					type: `${packageId}::core::BetResultEvent<${gamePackageId}::coinflip::Game>`,
					fields: {
						player_bet: 'heads',
						coin_outcome: 'heads',
						stake_amount: '1000000000',
						stake_amount_display: '1',
						outcome_amount: '2000000000',
						outcome_amount_display: '2',
					},
				},
			],
		});
	});

	it('keeps parsed event identity for JSON bet result events after other events', () => {
		const dryRun = {
			$kind: 'Transaction',
			commandResults: undefined,
			gasPaymentMocked: false,
			Transaction: {
				...transactionDefaults,
				effects: {
					...transactionDefaults.effects,
					status: { success: true, error: null },
				},
				events: [
					{
						...eventDefaults,
						eventType: `${packageId}::core::BetPlacedEvent`,
						json: {
							amount: '5000000',
							game_type: `${gamePackageId}::coinflip::CoinFlip`,
						},
					},
					{
						...eventDefaults,
						module: 'core',
						eventType: `${packageId}::core::BetResultEvent<${gamePackageId}::coinflip::Game>`,
						json: {
							player_bet: 'tails',
							coin_outcome: 'tails',
							stake_amount: '10000000000',
							outcome_amount: '20000000000',
						},
					},
				],
			},
		} satisfies RawDryRunResult;

		const summary = summarizeDryRun({
			dryRun,
			context: {
				coinDecimals: 9,
			},
		});

		expect(summary.events).toMatchObject([
			{
				type: `${packageId}::core::BetPlacedEvent`,
				fields: {
					amount: '5000000',
					amount_display: '0.005',
					game_type: `${gamePackageId}::coinflip::CoinFlip`,
				},
			},
			{
				type: `${packageId}::core::BetResultEvent<${gamePackageId}::coinflip::Game>`,
				game: 'coinflip',
				event: 'BetResultEvent',
				fields: {
					player_bet: 'tails',
					coin_outcome: 'tails',
					stake_amount: '10000000000',
					stake_amount_display: '10',
					outcome_amount: '20000000000',
					outcome_amount_display: '20',
				},
			},
		]);
	});

	it('summarizes failed dry-runs without balance or event data', () => {
		const status: SuiClientTypes.ExecutionStatus = {
			success: false,
			error: { $kind: 'Unknown', Unknown: null, message: 'MoveAbort in coinflip::play' },
		};
		const dryRun = {
			$kind: 'FailedTransaction',
			commandResults: undefined,
			gasPaymentMocked: false,
			FailedTransaction: {
				...transactionDefaults,
				status,
				effects: { ...transactionDefaults.effects, status },
			},
		} satisfies RawDryRunResult;
		const summary = summarizeDryRun({ dryRun, context: { coinDecimals: 9 } });

		expect(summary).toEqual({
			success: false,
			error: 'MoveAbort in coinflip::play',
			gasUsed: {
				computation: { raw: '0', display: '0' },
				storage: { raw: '0', display: '0' },
				rebate: { raw: '0', display: '0' },
				nonRefundableStorageFee: { raw: '0', display: '0' },
				net: { raw: '0', display: '0' },
			},
			balanceChanges: [],
			events: [],
		});
	});

	it.each([
		[undefined, '1000000 base units'],
		[6, '1'],
		[9, '0.001'],
	] as const)('displays a cancellation stake with %s decimals as %s', (coinDecimals, display) => {
		const { client } = createSugarClient({ network: 'testnet' });
		const coinType = '0x5::token::TOKEN';
		const bcs = client.sugar.bcs.PvPCoinflipGameCancelledEvent.serialize({
			game_id: gamePackageId,
			creator: owner,
			creator_is_tails: false,
			is_private: false,
			stake_per_player: '1000000',
			coin_type: { name: coinType },
		}).toBytes();
		const summary = summarizeDryRun({
			context: { coinDecimals },
			dryRun: {
				$kind: 'Transaction',
				commandResults: undefined,
				gasPaymentMocked: false,
				Transaction: {
					...transactionDefaults,
					effects: {
						...transactionDefaults.effects,
						gasUsed: { ...transactionDefaults.effects.gasUsed, computationCost: '1000000' },
					},
					events: [
						{
							...eventDefaults,
							module: 'pvp_coinflip',
							eventType: `${packageId}::pvp_coinflip::GameCancelledEvent<${coinType}>`,
							bcs,
							json: null,
						},
					],
				},
			},
		});
		expect(summary.events).toMatchObject([
			{
				event: 'GameCancelledEvent',
				fields: { stake_per_player: '1000000', stake_per_player_display: display },
			},
		]);
		assert.deepEqual(summary.gasUsed.computation, { raw: '1000000', display: '0.001' });
	});
});
