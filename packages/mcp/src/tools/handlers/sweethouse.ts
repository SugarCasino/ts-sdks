// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import {
	buildTransactionResult,
	createSugarClient,
	executeSessionTransaction,
	type McpConfig,
	resolveDefaultCoinType,
	type SugarClientBundle,
	type ToolTextResult,
	type TransactionSummaryContext,
} from '../../runtime/index.js';
import { toBaseUnits, toCurrencyAmountText } from '../../utils/index.js';
import { requireString } from '../../utils/validation.js';
import { assertHostedApprovalSupport, loadSessionSigner } from '../../wallet/index.js';
import { verifiedSessionBytes } from '../../wallet/session-transaction.js';
import type {
	BuildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInput,
	BuildSweetHouseDepositTransactionInput,
	BuildSweetHouseRedeemRequestTransactionInput,
} from '../schemas/index.js';
import {
	asTextResponse,
	coinMetadataForAmount,
	getConfigInput,
	getMode,
	getSugarPackageId,
	requestBrowserExecution,
	resolveCoinMetadata,
	resolveTransactionOwner,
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

function sweetHouseTarget({
	config,
	action,
}: {
	config: McpConfig;
	action: SweetHouseAction;
}): string {
	const functionName = SWEETHOUSE_FUNCTIONS[action];
	return `${getSugarPackageId({ config, pkg: 'core' })}::sweethouse::${functionName}`;
}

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
	return asTextResponse({
		mode: 'read-only',
		network: config.network,
		config,
		plan: {
			target: sweetHouseTarget({ config, action }),
			typeArguments: [coinType],
			requiredInputs,
			notes,
		},
		sweethouse: {
			action,
			coinType,
			packageId: getSugarPackageId({ config, pkg: 'core' }),
			sweetHouseId: config.sdk.objectIds.sweetHouse,
		},
	});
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

	if (
		mode === 'execute' &&
		input.executionWallet === 'session' &&
		(input.config != null || input.providerUrl != null)
	) {
		throw new Error(
			'SweetHouse session execution requires the default SDK configuration and network provider.',
		);
	}
	const bundle = createSugarClient(getConfigInput(input));
	if (mode === 'execute' && input.executionWallet !== 'session') {
		assertHostedApprovalSupport(bundle.config.network);
	}
	const { transaction, context } = await prepareTransaction(bundle);
	const built = await buildTransactionResult({
		mode: mode === 'execute' ? 'build' : mode,
		transaction,
		config: bundle.config,
		client: bundle.client,
		context,
	});
	if (mode !== 'execute') {
		return asTextResponse(built);
	}

	if (input.executionWallet === 'session') {
		const signer = await loadSessionSigner(input.sessionWalletId);
		const bytes = await verifiedSessionBytes({
			encoded: built.transactionBytesBase64,
			bundle,
			sender: signer.toSuiAddress(),
			packageName: getSugarPackageId({ config: bundle.config, pkg: 'core' }),
			module: 'sweethouse',
			functionName: SWEETHOUSE_FUNCTIONS[action],
			houseArgument: 0,
			transferResult: action === 'deposit',
		});
		const execution = await executeSessionTransaction({
			transaction: bytes,
			client: bundle.client,
			signer,
		});
		return asTextResponse({
			mode: 'execute',
			network: bundle.config.network,
			config: bundle.config,
			summary: built.summary,
			execution: { wallet: 'session', ...execution },
		});
	}
	return requestBrowserExecution(built);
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
			requiredInputs: ['owner', 'amount'],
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
			requiredInputs: ['owner', 'amount'],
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
			requiredInputs: ['owner', 'requestId'],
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
