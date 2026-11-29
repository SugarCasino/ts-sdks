// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import {
	buildTransactionResult,
	createSugarClient,
	executeSessionTransaction,
	type McpConfig,
	resolveDefaultCoinType,
	resolveOwnerAddress,
	type SugarClientBundle,
	type ToolTextResult,
	type TransactionSummaryContext,
} from '../../runtime/index.js';
import { toBaseUnits, toCurrencyAmountText } from '../../utils/index.js';
import { requireString } from '../../utils/validation.js';
import {
	assertHostedApprovalSupport,
	createExecutionBridge,
	loadSessionSigner,
	loadSessionWallet,
	resolveWebOrigin,
} from '../../wallet/index.js';
import { verifiedSessionBytes } from '../../wallet/session-transaction.js';
import { TOOL_NAMES } from '../names.js';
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

async function resolveTransactionOwner({
	input,
	bundle,
}: {
	input: Pick<SweetHouseInput, 'mode' | 'executionWallet' | 'owner' | 'sessionWalletId'>;
	bundle: SugarClientBundle;
}): Promise<string> {
	const sessionExecution = getMode(input.mode) === 'execute' && input.executionWallet === 'session';
	if (sessionExecution) {
		const sessionWallet = await loadSessionWallet(input.sessionWalletId);
		if (!sessionWallet) {
			throw new Error(
				`No session wallet exists. Call "${TOOL_NAMES.setupSessionWallet}" first, then fund its address before executing SweetHouse transactions.`,
			);
		}
		const sessionAddress = (await loadSessionSigner(input.sessionWalletId)).toSuiAddress();
		if (sessionWallet.address !== sessionAddress) {
			throw new Error(
				`The saved session wallet address does not match its keychain signer. Recover the intended wallet with "${TOOL_NAMES.setupSessionWallet}" before executing SweetHouse transactions.`,
			);
		}
		if (input.owner != null && input.owner !== '') {
			const requestedOwner = await resolveOwnerAddress({ owner: input.owner, bundle });
			if (requestedOwner !== sessionAddress) {
				throw new RangeError(
					'owner must match the local session wallet address when executionWallet is "session".',
				);
			}
		}
		return sessionAddress;
	}

	return resolveOwnerAddress({
		owner: requireString({ value: input.owner, fieldName: 'owner' }),
		bundle,
	});
}

async function buildSweetHouseTransactionTool({
	action,
	input,
	createTransaction,
	context,
}: {
	action: SweetHouseAction;
	input: SweetHouseInput;
	createTransaction: (bundle: SugarClientBundle) => Promise<Transaction>;
	context: (bundle: SugarClientBundle) => TransactionSummaryContext;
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
	const transaction = await createTransaction(bundle);
	const summaryContext = context(bundle);
	if (mode === 'execute') {
		if (input.executionWallet === 'session') {
			const built = await buildTransactionResult({
				mode: 'build',
				transaction,
				config: bundle.config,
				client: bundle.client,
				context: summaryContext,
			});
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
		const built = await buildTransactionResult({
			mode: 'build',
			transaction,
			config: bundle.config,
			client: bundle.client,
			context: summaryContext,
		});
		const execution = await createExecutionBridge({
			network: bundle.config.network,
			webOrigin: resolveWebOrigin({ network: bundle.config.network }),
			transactionBytesBase64: built.transactionBytesBase64 ?? '',
			summary: built.summary,
		});
		return asTextResponse({
			mode: 'execute',
			network: bundle.config.network,
			config: bundle.config,
			summary: built.summary,
			execution: { ...execution, status: 'pending' },
		});
	}

	return asTextResponse(
		await buildTransactionResult({
			mode,
			transaction,
			config: bundle.config,
			client: bundle.client,
			context: summaryContext,
		}),
	);
}

function sweetHouseContext({
	bundle,
	coinType,
	action,
	amount,
	amountDisplay,
	requestId,
}: {
	bundle: SugarClientBundle;
	coinType?: string | undefined;
	action: SweetHouseAction;
	amount?: bigint | undefined;
	amountDisplay?: string | undefined;
	requestId?: string | undefined;
}): TransactionSummaryContext {
	const coin = coinMetadataForAmount({ config: bundle.config, coinType });
	return {
		coinType: coin.coinType,
		...(amount == null ? {} : { stake: amount, stakeDisplay: amountDisplay }),
		coinDecimals: coin.decimals,
		gameInputs: {
			sweetHouseAction: action,
			...(requestId != null && requestId !== '' ? { requestId } : {}),
		},
	};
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

	return buildSweetHouseTransactionTool({
		action: 'deposit',
		input,
		createTransaction: async (bundle) => {
			const coin = coinMetadataForAmount({ config: bundle.config, coinType: input.coinType });
			return bundle.client.sugar.tx.sweetHouse.deposit({
				owner: await resolveTransactionOwner({ input, bundle }),
				coinType: coin.coinType,
				amount: toBaseUnits({ value: input.amount, fieldName: 'amount', decimals: coin.decimals }),
				gasBudget: input.gasBudget,
				useGasCoin: input.useGasCoin,
			});
		},
		context: (bundle) => {
			const coin = coinMetadataForAmount({ config: bundle.config, coinType: input.coinType });
			const amount = toBaseUnits({
				value: input.amount,
				fieldName: 'amount',
				decimals: coin.decimals,
			});
			return {
				...sweetHouseContext({
					bundle,
					coinType: input.coinType,
					action: 'deposit',
					amount,
					amountDisplay: toCurrencyAmountText({ value: input.amount, fieldName: 'amount' }),
				}),
				gasBudget: input.gasBudget,
			};
		},
	});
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

	return buildSweetHouseTransactionTool({
		action: 'redeem-request',
		input,
		createTransaction: async (bundle) => {
			const coin = coinMetadataForAmount({ config: bundle.config, coinType: input.coinType });
			return bundle.client.sugar.tx.sweetHouse.redeemRequest({
				owner: await resolveTransactionOwner({ input, bundle }),
				coinType: coin.coinType,
				amount: toBaseUnits({ value: input.amount, fieldName: 'amount', decimals: coin.decimals }),
				gasBudget: input.gasBudget,
			});
		},
		context: (bundle) => {
			const coin = coinMetadataForAmount({ config: bundle.config, coinType: input.coinType });
			const amount = toBaseUnits({
				value: input.amount,
				fieldName: 'amount',
				decimals: coin.decimals,
			});
			return {
				...sweetHouseContext({
					bundle,
					coinType: input.coinType,
					action: 'redeem-request',
					amount,
					amountDisplay: toCurrencyAmountText({ value: input.amount, fieldName: 'amount' }),
				}),
				gasBudget: input.gasBudget,
			};
		},
	});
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
		createTransaction: async (bundle) => {
			const coinType = resolveDefaultCoinType({ config: bundle.config, coinType: input.coinType });
			return bundle.client.sugar.tx.sweetHouse.claimOwnRedeemRequestAfterDelay({
				owner: await resolveTransactionOwner({ input, bundle }),
				coinType,
				requestId,
				gasBudget: input.gasBudget,
			});
		},
		context: (bundle) =>
			sweetHouseContext({
				bundle,
				coinType: input.coinType,
				action: 'claim-own-redeem-request-after-delay',
				requestId,
			}),
	});
}
