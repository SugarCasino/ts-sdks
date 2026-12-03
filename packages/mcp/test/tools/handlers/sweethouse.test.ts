// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import { beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
	buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionTool,
	buildSweetHouseDepositTransactionTool,
	buildSweetHouseRedeemRequestTransactionTool,
} from '../../../src/tools/handlers/index.js';
import { mockOfflineBuild, resolvedPackage } from '../../offline-build.js';
import { getBuildResult } from '../../result-assertions.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const owner = testAddress('a');
const requestId = testAddress('b');

let buildTransactionBytes: ReturnType<typeof mockOfflineBuild>;

beforeEach(() => {
	buildTransactionBytes = mockOfflineBuild();
});

describe('SweetHouse transaction tools', () => {
	it.each([
		{ executionWallet: 'session' as const, config: {} },
		{ executionWallet: 'session' as const, providerUrl: 'https://example.test' },
		{ executionWallet: 'connected' as const, config: {} },
		{ executionWallet: 'connected' as const, providerUrl: 'https://example.test' },
	])(
		'rejects execute overrides for the $executionWallet wallet before wallet access or network activity',
		async (override) => {
			await expect(
				buildSweetHouseDepositTransactionTool({
					mode: 'execute',
					...override,
				}),
			).rejects.toThrow(/configuration/u);
		},
	);
	it.each([
		[
			'deposit',
			() => buildSweetHouseDepositTransactionTool({ mode: 'read-only' }),
			'deposit_public_pool_and_mint_staked_coins',
			['owner', 'amount'],
		],
		[
			'redeem request',
			() => buildSweetHouseRedeemRequestTransactionTool({ mode: 'read-only' }),
			'redeem_request',
			['owner', 'amount'],
		],
		[
			'delayed claim',
			() =>
				buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionTool({
					mode: 'read-only',
				}),
			'claim_own_redeem_request_after_delay',
			['owner', 'requestId'],
		],
	])('returns a read-only plan for %s', async (_name, run, functionName, requiredInputs) => {
		const result = await run();
		const content = z
			.object({
				mode: z.literal('read-only'),
				plan: z.object({ target: z.string(), requiredInputs: z.array(z.string()) }),
				sweethouse: z.object({ packageId: z.string(), sweetHouseId: z.string() }),
			})
			.parse(result.structuredContent);

		expect(content.mode).toBe('read-only');
		expect(content.plan.target).toContain(`::sweethouse::${functionName}`);
		expect(content.plan.requiredInputs).toEqual(requiredInputs);
		expect(content.sweethouse.packageId).toMatch(/^(?:0x|@suigar\/)/u);
		expect(content.sweethouse.sweetHouseId).toMatch(/^0x/u);
	});

	it.each([
		['deposit', buildSweetHouseDepositTransactionTool],
		['redeem request', buildSweetHouseRedeemRequestTransactionTool],
	] as const)(
		'validates the %s coin before owner and owner before amount',
		async (_name, build) => {
			const coinType = '0x5::token::UNKNOWN';
			await expect(build({ coinType })).rejects.toThrow(
				`Unable to resolve decimals for coin type ${normalizeStructTag(coinType)}.`,
			);
			await expect(build({})).rejects.toThrow('Missing required field: owner.');
			await expect(build({ owner })).rejects.toThrow('Missing or invalid amount.');
		},
	);

	it.each([
		[1e-9, '0.000000001'],
		['.000000001', '.000000001'],
	] as const)('summarizes a deposit of %s SUI as one MIST', async (amount, stakeDisplay) => {
		const result = await buildSweetHouseDepositTransactionTool({ owner, amount });
		expect(getBuildResult(result.structuredContent).summary).toMatchObject({
			stake: '1',
			stakeDisplay,
		});
	});

	it('builds SDK-backed SweetHouse transactions', async () => {
		const coinType = '0x5::token::USD';
		const canonicalType = normalizeStructTag(coinType);
		const config = { coins: { usdc: { coinType, decimals: 4 } } };
		const [deposit, redeem, claim] = await Promise.all([
			buildSweetHouseDepositTransactionTool({
				mode: 'build',
				owner,
				amount: '1.25',
				config,
				coinType,
			}),
			buildSweetHouseRedeemRequestTransactionTool({
				mode: 'build',
				owner,
				amount: '1.25',
				config: { ...config, packageIds: { core: resolvedPackage } },
				coinType: canonicalType,
			}),
			buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionTool({
				mode: 'build',
				owner,
				requestId,
				config,
				coinType,
			}),
		]);

		const depositSummary = getBuildResult(deposit.structuredContent).summary;
		const redeemSummary = getBuildResult(redeem.structuredContent).summary;
		const claimSummary = getBuildResult(claim.structuredContent).summary;

		const coin = { coinType: canonicalType, coinDecimals: 4 };
		const amount = { ...coin, stake: '12500', stakeDisplay: '1.25' };
		expect(depositSummary).toMatchObject(amount);
		expect(redeemSummary).toMatchObject(amount);
		expect(claimSummary).toMatchObject(coin);
		expect(claimSummary).not.toHaveProperty('stake');
		expect(depositSummary.gameInputs).toEqual({ sweetHouseAction: 'deposit' });
		expect(redeemSummary.gameInputs).toEqual({ sweetHouseAction: 'redeem-request' });
		expect(claimSummary.gameInputs).toEqual({
			sweetHouseAction: 'claim-own-redeem-request-after-delay',
			requestId,
		});
		for (const [summary, fn] of [
			[depositSummary, 'deposit_public_pool_and_mint_staked_coins'],
			[redeemSummary, 'redeem_request'],
			[claimSummary, 'claim_own_redeem_request_after_delay'],
		] as const) {
			expect(summary.sender).toBe(owner);
			expect(summary.commands).toContainEqual(
				expect.objectContaining({ target: resolvedPackage + '::sweethouse::' + fn }),
			);
			expect(summary.commandCount).toBe(summary.commands.length);
		}
		expect(claimSummary.objectInputs).toContain(normalizeSuiAddress('0x6'));
		expect(buildTransactionBytes).toHaveBeenCalledTimes(3);
	});

	it.each([
		[
			'deposit',
			(coinType: string) => buildSweetHouseDepositTransactionTool({ owner, coinType, amount: '1' }),
		],
		[
			'redeem request',
			(coinType: string) =>
				buildSweetHouseRedeemRequestTransactionTool({ owner, coinType, amount: '1' }),
		],
	] as const)('reports missing decimals for an unconfigured %s coin', async (_action, build) => {
		const coinType = '0x5::token::UNKNOWN';
		await expect(build(coinType)).rejects.toThrow(
			`Unable to resolve decimals for coin type ${normalizeStructTag(coinType)}.`,
		);
	});

	it('reports hosted approval support before accessing the network or wallet', async () => {
		await expect(
			buildSweetHouseDepositTransactionTool({ network: 'testnet', mode: 'execute' }),
		).rejects.toThrow(/hosted approval site/u);
	});
});
