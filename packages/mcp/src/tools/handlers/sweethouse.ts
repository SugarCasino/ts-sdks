// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { coinMetadataForAmount, resolveCoinMetadata } from '../../runtime/coins.js';
import {
	createSugarClient,
	getSugarPackageId,
	resolveDefaultCoinType,
	type SugarClientBundle,
	type SweetHouseReadOnlyPlan,
	type ToolTextResult,
	type TransactionSummaryContext,
} from '../../runtime/index.js';
import { toBaseUnits, toCurrencyAmountText } from '../../utils/index.js';
import { requireString } from '../../utils/validation.js';
import { assertHostedApprovalSupport } from '../../wallet/index.js';
import { resolveTransactionOwner } from '../../wallet/owner.js';
import {
	type BuildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInput,
	type BuildSweetHouseDepositTransactionInput,
	type BuildSweetHouseRedeemRequestTransactionInput,
	SWEETHOUSE_AMOUNT_REQUIRED_FIELDS,
	SWEETHOUSE_CLAIM_REQUIRED_FIELDS,
} from '../schemas/index.js';
import {
	assertTrustedExecutionConfig,
	asTextResponse,
	finishTransaction,
	getConfigInput,
	getMode,
	readOnlyPlanBase,
} from './shared.js';

type SweetHouseAction = 'deposit' | 'redeem-request' | 'claim-own-redeem-request-after-delay';

type SweetHouseInput =
	| BuildSweetHouseDepositTransactionInput
	| BuildSweetHouseRedeemRequestTransactionInput
	| BuildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInput;

const SWEETHOUSE_FUNCTIONS = {
	deposit: 'deposit_public_pool_and_mint_staked_coins',
	'redeem-request': 'redeem_request',
	'claim-own-redeem-request-after-delay': 'claim_own_redeem_request_after_delay',
} as const satisfies Record<SweetHouseAction, string>;

function sweetHousePlan({
	input,
	action,
	requiredInputs,
	notes,
}: {
	input: SweetHouseInput;
	action: SweetHouseAction;
	requiredInputs: Array<string>;
	notes: Array<string>;
}): ToolTextResult {
	const { config } = createSugarClient(getConfigInput(input));
	const coinType = resolveDefaultCoinType({ config, coinType: input.coinType });
	const packageId = getSugarPackageId({ config, pkg: 'core' });
	return asTextResponse({
		...readOnlyPlanBase(config, {
			target: `${packageId}::sweethouse::${SWEETHOUSE_FUNCTIONS[action]}`,
			typeArguments: [coinType],
			requiredInputs,
			notes,
		}),
		sweethouse: {
			action,
			coinType,
			packageId,
			sweetHouseId: config.sdk.objectIds.sweetHouse,
		},
	} satisfies SweetHouseReadOnlyPlan);
}

async function buildSweetHouseTransactionTool({
	action,
	input,
	prepareTransaction,
}: {
	action: SweetHouseAction;
	input: SweetHouseInput;
	prepareTransaction: (bundle: SugarClientBundle) => Promise<{
		transaction: Transaction;
		context: TransactionSummaryContext;
	}>;
}): Promise<ToolTextResult> {
	const mode = getMode(input.mode);
	if (mode === 'read-only') {
		throw new Error('Handle "read-only" mode before transaction execution.');
	}

	assertTrustedExecutionConfig({ mode, input });
	const bundle = createSugarClient(getConfigInput(input));
	if (mode === 'execute' && input.executionWallet !== 'session') {
		assertHostedApprovalSupport(bundle.config.network);
	}
	const { transaction, context } = await prepareTransaction(bundle);
	return finishTransaction({
		mode,
		transaction,
		bundle,
		context,
		session:
			input.executionWallet === 'session'
				? {
						walletId: input.sessionWalletId,
						packageName: getSugarPackageId({ config: bundle.config, pkg: 'core' }),
						module: 'sweethouse',
						functionName: SWEETHOUSE_FUNCTIONS[action],
						houseArgument: 0,
						transferResult: action === 'deposit',
					}
				: undefined,
	});
}

function buildSweetHouseAmountTransaction(
	input: BuildSweetHouseDepositTransactionInput,
	action: 'deposit' | 'redeem-request',
): Promise<ToolTextResult> {
	return buildSweetHouseTransactionTool({
		action,
		input,
		prepareTransaction: async (bundle) => {
			const coin = coinMetadataForAmount({ config: bundle.config, coinType: input.coinType });
			const owner = await resolveTransactionOwner({
				input,
				bundle,
				operation: 'SweetHouse transactions',
			});
			const stakeDisplay = toCurrencyAmountText({ value: input.amount, fieldName: 'amount' });
			const amount = toBaseUnits({
				value: stakeDisplay,
				fieldName: 'amount',
				decimals: coin.decimals,
			});
			const options = { owner, coinType: coin.coinType, amount, gasBudget: input.gasBudget };
			const sweetHouse = bundle.client.sugar.tx.sweetHouse;
			const transaction =
				action === 'deposit'
					? sweetHouse.deposit({ ...options, useGasCoin: input.useGasCoin })
					: sweetHouse.redeemRequest(options);
			return {
				transaction,
				context: {
					coinType: coin.coinType,
					coinDecimals: coin.decimals,
					stake: amount,
					stakeDisplay,
					gameInputs: { sweetHouseAction: action },
					gasBudget: input.gasBudget,
				},
			};
		},
	});
}

export async function buildSweetHouseDepositTransactionTool(
	input: BuildSweetHouseDepositTransactionInput = {},
): Promise<ToolTextResult> {
	if (getMode(input.mode) === 'read-only') {
		return sweetHousePlan({
			input,
			action: 'deposit',
			requiredInputs: [...SWEETHOUSE_AMOUNT_REQUIRED_FIELDS],
			notes: ['Deposits into the SweetHouse public pool and returns staked coins to owner.'],
		});
	}

	return buildSweetHouseAmountTransaction(input, 'deposit');
}

export async function buildSweetHouseRedeemRequestTransactionTool(
	input: BuildSweetHouseRedeemRequestTransactionInput = {},
): Promise<ToolTextResult> {
	if (getMode(input.mode) === 'read-only') {
		return sweetHousePlan({
			input,
			action: 'redeem-request',
			requiredInputs: [...SWEETHOUSE_AMOUNT_REQUIRED_FIELDS],
			notes: ['Creates a SweetHouse redeem request by spending staked coins from owner.'],
		});
	}

	return buildSweetHouseAmountTransaction(input, 'redeem-request');
}

export async function buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionTool(
	input: BuildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInput = {},
): Promise<ToolTextResult> {
	if (getMode(input.mode) === 'read-only') {
		return sweetHousePlan({
			input,
			action: 'claim-own-redeem-request-after-delay',
			requiredInputs: [...SWEETHOUSE_CLAIM_REQUIRED_FIELDS],
			notes: [
				'Claims a delayed redeem request. The signer must be the address that created the request.',
			],
		});
	}

	const requestId = requireString({ value: input.requestId, fieldName: 'requestId' });
	return buildSweetHouseTransactionTool({
		action: 'claim-own-redeem-request-after-delay',
		input,
		prepareTransaction: async (bundle) => {
			const coin = resolveCoinMetadata({ config: bundle.config, coinType: input.coinType });
			const transaction = bundle.client.sugar.tx.sweetHouse.claimOwnRedeemRequestAfterDelay({
				owner: await resolveTransactionOwner({
					input,
					bundle,
					operation: 'SweetHouse transactions',
				}),
				coinType: coin.coinType,
				requestId,
				gasBudget: input.gasBudget,
			});
			return {
				transaction,
				context: {
					coinType: coin.coinType,
					coinDecimals: coin.decimals,
					gameInputs: { sweetHouseAction: 'claim-own-redeem-request-after-delay', requestId },
				},
			};
		},
	});
}
