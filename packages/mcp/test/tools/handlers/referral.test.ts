// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Transaction } from '@mysten/sui/transactions';
import { assert, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import * as runtime from '../../../src/runtime/index.js';
import {
	buildReferralCommissionClaimTransactionTool,
	buildReferralLevelUpUsdRewardsClaimTransactionTool,
	getReferralCommissionTool,
} from '../../../src/tools/handlers/index.js';
import * as wallet from '../../../src/wallet/index.js';
import { mockOfflineBuild, resolvedPackage } from '../../offline-build.js';
import { getBuildResult, getReadOnlyPlan } from '../../result-assertions.js';

const owner = `0x${'a'.repeat(64)}`;

beforeEach(() => {
	mockOfflineBuild();
});

describe('referral transaction tools', () => {
	it.each(['mainnet', 'testnet'] as const)(
		'sends the built %s commission claim to the configured approval bridge once',
		async (network) => {
			vi.stubEnv('SUGAR_MCP_BRIDGE_WEB_URL', 'https://example.test');
			onTestFinished(() => {
				vi.unstubAllEnvs();
			});
			const approval = { requestId: 'referral-test', approvalUrl: 'https://example.test/approval' };
			const bridge = vi.spyOn(wallet, 'createExecutionBridge').mockResolvedValue(approval);
			const build = vi.spyOn(runtime, 'buildTransactionResult');
			const result = await buildReferralCommissionClaimTransactionTool({
				network,
				owner,
				mode: 'execute',
			});
			expect(build).toHaveBeenCalledTimes(1);
			expect(build).toHaveBeenCalledWith(expect.objectContaining({ mode: 'build' }));
			expect(bridge).toHaveBeenCalledTimes(1);
			expect(bridge.mock.calls[0]?.[0]).toMatchObject({
				webOrigin: 'https://example.test',
				summary: { gameInputs: { referralClaim: 'commission' } },
			});
			const request = bridge.mock.calls[0]?.[0];
			assert(request);
			const buildResult = build.mock.results[0];
			assert(buildResult?.type === 'return');
			const built = await buildResult.value;
			expect(request.network).toBe(network);
			expect(request.transactionBytesBase64).toBe(built.transactionBytesBase64);
			const decoded = Transaction.from(request.transactionBytesBase64).getData();
			expect(request.summary).toMatchObject({
				sender: owner,
				commandCount: decoded.commands.length,
			});
			expect(decoded.sender).toBe(owner);
			expect(result.structuredContent).toMatchObject({
				mode: 'execute',
				network,
				config: built.config,
				summary: built.summary,
				execution: { ...approval, status: 'pending' },
			});
		},
	);

	it('reports hosted approval support before accessing the network or wallet', async () => {
		await expect(
			buildReferralCommissionClaimTransactionTool({ network: 'testnet', mode: 'execute' }),
		).rejects.toThrow(/hosted approval site/u);
	});
	it.each([
		['commission claim', () => buildReferralCommissionClaimTransactionTool({ mode: 'read-only' })],
		[
			'level-up USD rewards claim',
			() =>
				buildReferralLevelUpUsdRewardsClaimTransactionTool({
					mode: 'read-only',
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

	it.each([
		{ asset: 'sui', selection: {} },
		{ asset: 'usdc', selection: { coinType: `${owner}::token::USD` } },
	] as const)(
		'uses configured $asset consistently for a commission',
		async ({ asset, selection }) => {
			const config = {
				coins: {
					sui: { coinType: `${owner}::token::CUSTOM`, decimals: 0 },
					usdc: { coinType: `${owner}::token::USD` },
				},
			};
			const bundle = runtime.createSugarClient({ network: 'testnet', config });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			const getCommission = vi
				.spyOn(bundle.client.sugar.view.referral, 'getCommission')
				.mockResolvedValue(1n);
			const claimCommission = vi.spyOn(bundle.client.sugar.tx.referral, 'claimCommission');
			const coinType = bundle.config.sdk.coins[asset].coinType;
			const input = { owner, config, ...selection };
			const read = await getReferralCommissionTool(input);
			const plan = await buildReferralCommissionClaimTransactionTool({
				...input,
				mode: 'read-only',
			});
			await buildReferralCommissionClaimTransactionTool({ ...input, mode: 'build' });
			expect(getCommission).toHaveBeenCalledExactlyOnceWith({ owner, coinType });
			expect(claimCommission).toHaveBeenCalledWith(expect.objectContaining({ owner, coinType }));
			expect(read.structuredContent).toMatchObject({ referral: { coinType } });
			expect(getReadOnlyPlan(plan.structuredContent).plan.typeArguments).toEqual([coinType]);
		},
	);

	it('uses the generated commission claim target in its referral plan', async () => {
		const result = await buildReferralCommissionClaimTransactionTool({
			mode: 'read-only',
		});
		const content = getReadOnlyPlan(result.structuredContent);

		expect(content.plan.target).toContain('::claim_commission_balance');
	});

	it('uses the generated level-up USD claim target in its referral plan', async () => {
		const result = await buildReferralLevelUpUsdRewardsClaimTransactionTool({
			mode: 'read-only',
		});
		const content = getReadOnlyPlan(result.structuredContent);

		expect(content.plan.target).toMatch(/::referral::claim_referrer_level_up_usd_rewards_v2$/u);
	});

	it('builds SDK-backed commission and level-up USD reward claims', async () => {
		const [commission, levelUp] = await Promise.all([
			buildReferralCommissionClaimTransactionTool({ mode: 'build', owner }),
			buildReferralLevelUpUsdRewardsClaimTransactionTool({
				mode: 'build',
				owner,
			}),
		]);
		const commissionSummary = getBuildResult(commission.structuredContent).summary;
		const levelUpSummary = getBuildResult(levelUp.structuredContent).summary;

		expect(commissionSummary.gameInputs).toEqual({
			referralClaim: 'commission',
		});
		expect(levelUpSummary.gameInputs).toEqual({
			referralClaim: 'level-up-usd-rewards',
		});
		expect(commissionSummary.commands).toContainEqual(
			expect.objectContaining({
				target: resolvedPackage + '::referral::claim_commission_balance',
			}),
		);
		expect(levelUpSummary.commands).toContainEqual(
			expect.objectContaining({
				target: resolvedPackage + '::referral::claim_referrer_level_up_usd_rewards_v2',
			}),
		);
	});
});
