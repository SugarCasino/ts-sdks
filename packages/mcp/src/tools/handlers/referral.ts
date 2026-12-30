// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { coinMetadataForAmount } from '../../runtime/coins.js';
import {
	createSugarClient,
	getSugarPackageId,
	type McpConfig,
	resolveOwnerAddress,
} from '../../runtime/index.js';
import { formatBaseUnitAmount } from '../../utils/index.js';
import { requireString } from '../../utils/validation.js';
import { assertHostedApprovalSupport } from '../../wallet/index.js';
import {
	type BuildReferralCommissionClaimTransactionInput,
	type BuildReferralLevelUpUsdRewardsClaimTransactionInput,
	type GetReferralCommissionInput,
	type GetReferralLevelUpUsdRewardsInput,
	REFERRAL_CLAIM_REQUIRED_FIELDS,
} from '../schemas/index.js';
import type {
	ReferralClaimKind,
	ReferralClaimReadOnlyPlan,
	ReferralClaimReadResult,
	ToolTextResult,
} from '../types.js';
import {
	assertTrustedExecutionConfig,
	asTextResponse,
	finishTransaction,
	getConfigInput,
	getMode,
	readOnlyPlanBase,
} from './shared.js';

function referralCoin({
	config,
	kind,
	coinType,
}: {
	config: McpConfig;
	kind: ReferralClaimKind;
	coinType: string | undefined;
}) {
	return kind === 'commission'
		? coinMetadataForAmount({ config, coinType })
		: config.sdk.coins.usdc;
}

async function referralClaimReadResult({
	input,
	kind,
}: {
	input: Partial<GetReferralCommissionInput>;
	kind: ReferralClaimKind;
}): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const owner = await resolveOwnerAddress({
		owner: requireString({ value: input.owner, fieldName: 'owner' }),
		bundle,
	});
	const coin = referralCoin({ config: bundle.config, kind, coinType: input.coinType });
	const amount =
		kind === 'commission'
			? await bundle.client.sugar.view.referral.getCommission({
					owner,
					coinType: coin.coinType,
				})
			: await bundle.client.sugar.view.referral.getLevelUpUsdRewards({
					owner,
				});

	return asTextResponse({
		network: bundle.config.network,
		config: bundle.config,
		owner,
		referral: {
			kind,
			coinType: coin.coinType,
			amount: amount.toString(),
			amountDisplay: formatBaseUnitAmount({ value: amount, decimals: coin.decimals }),
			notes: [
				'Amount is simulated with the SDK claim transaction and is not a signed or executed claim.',
			],
		},
	} satisfies ReferralClaimReadResult);
}

export async function getReferralCommissionTool(
	input: Partial<GetReferralCommissionInput> = {},
): Promise<ToolTextResult> {
	return referralClaimReadResult({ input, kind: 'commission' });
}

export async function getReferralLevelUpUsdRewardsTool(
	input: Partial<GetReferralLevelUpUsdRewardsInput> = {},
): Promise<ToolTextResult> {
	return referralClaimReadResult({ input, kind: 'level-up-usd-rewards' });
}

function referralReadOnlyPlan({
	input,
	kind,
}: {
	input: BuildReferralCommissionClaimTransactionInput;
	kind: ReferralClaimKind;
}): ToolTextResult {
	const { config } = createSugarClient(getConfigInput(input));
	const coin = referralCoin({ config, kind, coinType: input.coinType });
	const packageId = getSugarPackageId({ config, pkg: 'referral' });
	const claimFunction =
		kind === 'commission' ? 'claim_commission_balance' : 'claim_referrer_level_up_usd_rewards_v2';
	return asTextResponse({
		...readOnlyPlanBase({
			config,
			plan: {
				target: `${packageId}::referral::${claimFunction}`,
				typeArguments: [coin.coinType],
				requiredInputs: [...REFERRAL_CLAIM_REQUIRED_FIELDS],
				notes: ['The SDK transfers the coin returned by the referral claim to the owner.'],
			},
		}),
		referral: {
			kind,
			coinType: coin.coinType,
			packageId,
		},
	} satisfies ReferralClaimReadOnlyPlan);
}

async function buildReferralClaimTransactionTool({
	input,
	kind,
}: {
	input: BuildReferralCommissionClaimTransactionInput;
	kind: ReferralClaimKind;
}): Promise<ToolTextResult> {
	const mode = getMode(input.mode);
	if (mode === 'read-only') {
		return referralReadOnlyPlan({ input, kind });
	}

	assertTrustedExecutionConfig({ mode, input });
	const bundle = createSugarClient(getConfigInput(input));
	if (mode === 'execute') {
		assertHostedApprovalSupport(bundle.config.network);
	}
	const owner = await resolveOwnerAddress({
		owner: requireString({ value: input.owner, fieldName: 'owner' }),
		bundle,
	});
	const coin = referralCoin({ config: bundle.config, kind, coinType: input.coinType });
	const transaction =
		kind === 'commission'
			? bundle.client.sugar.tx.referral.claimCommission({
					owner,
					coinType: coin.coinType,
					gasBudget: input.gasBudget,
				})
			: bundle.client.sugar.tx.referral.claimLevelUpUsdRewards({
					owner,
					gasBudget: input.gasBudget,
				});
	return finishTransaction({
		mode,
		transaction,
		bundle,
		context: {
			coinType: coin.coinType,
			gasBudget: input.gasBudget,
			gameInputs: { referralClaim: kind },
		},
	});
}

export async function buildReferralCommissionClaimTransactionTool(
	input: BuildReferralCommissionClaimTransactionInput = {},
): Promise<ToolTextResult> {
	return buildReferralClaimTransactionTool({ input, kind: 'commission' });
}

export async function buildReferralLevelUpUsdRewardsClaimTransactionTool(
	input: BuildReferralLevelUpUsdRewardsClaimTransactionInput = {},
): Promise<ToolTextResult> {
	return buildReferralClaimTransactionTool({
		input,
		kind: 'level-up-usd-rewards',
	});
}
