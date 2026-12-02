// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import type { ClientWithExtensions } from '@mysten/sui/client';
import type { Signer } from '@mysten/sui/cryptography';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction } from '@mysten/sui/transactions';
import {
	isValidSuiAddress,
	isValidSuiNSName,
	normalizeStructTag,
	normalizeSuiAddress,
	normalizeSuiNSName,
	SUI_DECIMALS,
} from '@mysten/sui/utils';
import {
	sugar,
	type SugarClient,
	type SugarNetwork,
	SUPPORTED_SUI_NETWORKS,
} from '@sugarcasino/sdk';
import { formatBaseUnitAmount } from '../utils/index.js';
import { isNonArrayRecord } from '../utils/record.js';
import { requireChoice } from '../utils/validation.js';
import { readPersistedDefaultNetwork } from '../wallet/credentials.js';
import {
	extractDryRunErrors,
	resolveSugarEventPackages,
	sugarEventPackageIds,
	summarizeDryRun,
	toJsonValue,
} from './dry-run.js';
import type {
	BuilderMode,
	BuildTransactionResult,
	McpConfig,
	RawDryRunResult,
	SugarMcpConfigInput,
	TransactionSummary,
	TransactionSummaryContext,
	TransactionSummaryDetails,
} from './types.js';

const DEFAULT_PROVIDER_URLS: Record<SugarNetwork, string> = {
	mainnet: 'https://fullnode.mainnet.sui.io:443',
	testnet: 'https://fullnode.testnet.sui.io:443',
};

// IPv4 subnets also match IPv4-mapped IPv6 addresses such as ::ffff:127.0.0.1.
const PRIVATE_PROVIDER_ADDRESSES = new BlockList();
for (const [address, prefix] of [
	['0.0.0.0', 8],
	['10.0.0.0', 8],
	['100.64.0.0', 10],
	['127.0.0.0', 8],
	['169.254.0.0', 16],
	['172.16.0.0', 12],
	['192.0.0.0', 24],
	['192.168.0.0', 16],
	['198.18.0.0', 15],
	['224.0.0.0', 4],
	['240.0.0.0', 4],
] as const) {
	PRIVATE_PROVIDER_ADDRESSES.addSubnet(address, prefix, 'ipv4');
}
// `::/96` holds IPv4-compatible addresses such as ::7f00:1, and the translation prefixes embed IPv4 addresses.
for (const [address, prefix] of [
	['::', 96],
	['64:ff9b::', 96],
	['64:ff9b:1::', 48],
	['2002::', 16],
	['fc00::', 7],
	['fe80::', 10],
	['fec0::', 10],
	['ff00::', 8],
] as const) {
	PRIVATE_PROVIDER_ADDRESSES.addSubnet(address, prefix, 'ipv6');
}

export function normalizeNetwork(network?: string): SugarNetwork {
	const resolvedNetwork = network ?? readPersistedDefaultNetwork();
	return requireChoice({
		value: resolvedNetwork,
		choices: SUPPORTED_SUI_NETWORKS,
		fieldName: 'network',
		createError: () =>
			new RangeError(
				`Unsupported network: ${resolvedNetwork}. Use one of: ${SUPPORTED_SUI_NETWORKS.join(', ')}.`,
			),
	});
}

export function getProviderUrl({
	network,
	providerUrl,
}: {
	network: SugarNetwork;
	providerUrl?: string | undefined;
}): string {
	if (providerUrl != null) {
		const host = providerHost(providerUrl);
		if (host === 'localhost' || host.endsWith('.localhost') || isPrivateAddress(host)) {
			throw privateProviderError(host);
		}
	}
	return providerUrl ?? DEFAULT_PROVIDER_URLS[network];
}

function providerHost(providerUrl: string): string {
	return new URL(providerUrl).hostname.replaceAll(/^\[|\]$/gu, '').replace(/\.$/u, '');
}

function isPrivateAddress(address: string): boolean {
	const ipVersion = isIP(address);
	return (
		ipVersion !== 0 && PRIVATE_PROVIDER_ADDRESSES.check(address, ipVersion === 4 ? 'ipv4' : 'ipv6')
	);
}

function privateProviderError(host: string): RangeError {
	return new RangeError(
		`Invalid providerUrl: ${host} is a loopback, private or link-local address. Use a public HTTPS Sui gRPC endpoint or omit providerUrl.`,
	);
}

/**
 * Rejects a provider URL whose host name resolves to a private address. shortcut: the gRPC client
 * resolves the name again, so DNS rebinding between the two lookups still passes; pin the resolved
 * address in the transport if that matters.
 */
export async function assertPublicProviderUrl(providerUrl: string): Promise<void> {
	const host = providerHost(providerUrl);
	if (isIP(host) !== 0) {
		getProviderUrl({ network: 'mainnet', providerUrl });
		return;
	}
	let addresses: Array<{ address: string }>;
	try {
		addresses = await lookup(host, { all: true, order: 'verbatim' });
	} catch {
		// A name that does not resolve cannot reach any address either.
		return;
	}
	if (addresses.some(({ address }) => isPrivateAddress(address))) {
		throw privateProviderError(host);
	}
}

export type SugarClientBundle = {
	client: ClientWithExtensions<
		{
			sugar: SugarClient;
		},
		SuiGrpcClient
	>;
	config: McpConfig;
};

export function createSugarClient(input: SugarMcpConfigInput = {}): SugarClientBundle {
	const network = normalizeNetwork(input.network);
	const providerUrl = getProviderUrl({ network, providerUrl: input.providerUrl });
	const baseClient = new SuiGrpcClient({
		baseUrl: providerUrl,
		network,
	});
	const client = baseClient.$extend(
		sugar({
			config: input.config,
			partner: input.partner,
		}),
	);

	return {
		client,
		config: {
			network,
			providerUrl,
			sdk: client.sugar.getConfig(),
		} satisfies McpConfig,
	};
}

export function resolveDefaultCoinType({
	config,
	coinType,
}: {
	config: McpConfig;
	coinType?: string | undefined;
}): string {
	return normalizeStructTag(coinType ?? config.sdk.coins.sui.coinType);
}

export async function resolveOwnerAddress({
	owner,
	bundle,
}: {
	owner: string;
	bundle: SugarClientBundle;
}): Promise<string> {
	try {
		const normalizedAddress = normalizeSuiAddress(owner);
		if (isValidSuiAddress(normalizedAddress)) {
			return normalizedAddress;
		}
	} catch {
		// Fall through to SuiNS validation.
	}

	if (!isValidSuiNSName(owner)) {
		throw new TypeError(
			'owner must be a valid Sui address or SuiNS name such as name.sui or sub.name.sui.',
		);
	}

	const normalizedName = normalizeSuiNSName(owner, 'dot');
	const { address } = await bundle.client.core.resolveNameServiceAddress({
		name: normalizedName,
	});
	if (address == null || address === '') {
		throw new Error(`SuiNS name ${normalizedName} did not resolve to an address.`);
	}

	return normalizeSuiAddress(address);
}

async function dryRunTransaction({
	transaction,
	client,
}: {
	transaction: Transaction;
	client: SugarClientBundle['client'];
}): Promise<RawDryRunResult> {
	return client.core.simulateTransaction({
		transaction,
		include: {
			effects: true,
			events: true,
			balanceChanges: true,
		},
	});
}

function summaryDetails(context: TransactionSummaryContext): TransactionSummaryDetails {
	return {
		...(context.game ? { game: context.game } : {}),
		...(context.action ? { action: context.action } : {}),
		...(context.coinType != null && context.coinType !== ''
			? { coinType: normalizeStructTag(context.coinType) }
			: {}),
		...(context.cashStake == null
			? {}
			: { cashStake: context.cashStake, cashStakeDisplay: context.cashStakeDisplay }),
		...(context.betCount == null ? {} : { betCount: context.betCount }),
		...(context.stake == null ? {} : { stake: String(context.stake) }),
		...(context.stakeDisplay != null && context.stakeDisplay !== ''
			? { stakeDisplay: context.stakeDisplay }
			: {}),
		...(context.coinDecimals == null ? {} : { coinDecimals: context.coinDecimals }),
		...(context.gameInputs ? { gameInputs: context.gameInputs } : {}),
	};
}

function summarizeDryRunTransaction({
	transaction,
	context = {},
}: {
	transaction: Transaction;
	context?: TransactionSummaryContext | undefined;
}): TransactionSummary {
	let data: ReturnType<Transaction['getData']>;
	try {
		data = transaction.getData();
	} catch {
		const gasBudget = context.gasBudget == null ? null : String(context.gasBudget);
		return {
			sender: null,
			gasBudget,
			gasBudgetDisplay:
				gasBudget == null
					? null
					: formatBaseUnitAmount({ value: gasBudget, decimals: SUI_DECIMALS }),
			gasPrice: null,
			commandCount: 0,
			commands: [],
			inputs: 0,
			objectInputs: [],
			...summaryDetails(context),
		};
	}

	return summarizeTransaction(data, context);
}

function summarizeTransaction(
	data: ReturnType<Transaction['getData']>,
	context: TransactionSummaryContext,
): TransactionSummary {
	const commands = (data.commands ?? []).map((command) => {
		const kind = command.$kind ?? Object.keys(command)[0] ?? 'Unknown';
		const moveCall = command.MoveCall;
		const target =
			moveCall?.package != null &&
			moveCall?.package !== '' &&
			moveCall?.module &&
			moveCall?.function
				? `${moveCall.package}::${moveCall.module}::${moveCall.function}`
				: undefined;
		return {
			kind,
			...(target != null && target !== '' ? { target } : {}),
			...(moveCall?.typeArguments ? { typeArguments: moveCall.typeArguments } : {}),
		};
	});

	const objectInputs: Array<string> = [];
	for (const input of data.inputs ?? []) {
		const objectId =
			input.UnresolvedObject?.objectId ??
			input.Object?.ImmOrOwnedObject?.objectId ??
			input.Object?.Receiving?.objectId ??
			input.Object?.SharedObject?.objectId;
		if (objectId != null) {
			objectInputs.push(objectId);
		}
	}

	return {
		sender: data.sender ?? null,
		gasBudget: data.gasData?.budget == null ? null : String(data.gasData.budget),
		gasBudgetDisplay:
			data.gasData?.budget == null
				? null
				: formatBaseUnitAmount({ value: data.gasData.budget, decimals: SUI_DECIMALS }),
		gasPrice: data.gasData?.price == null ? null : String(data.gasData.price),
		commandCount: commands.length,
		commands,
		inputs: data.inputs?.length ?? 0,
		objectInputs,
		...summaryDetails(context),
	};
}

export async function buildTransactionResult({
	mode,
	transaction,
	config,
	client,
	context,
}: {
	mode: Exclude<BuilderMode, 'read-only' | 'execute'>;
	transaction: Transaction;
	config: McpConfig;
	client: SugarClientBundle['client'];
	context: TransactionSummaryContext;
}): Promise<BuildTransactionResult> {
	if (mode === 'dry-run') {
		const summary = summarizeDryRunTransaction({ transaction, context });
		const eventPackages = resolveSugarEventPackages({
			network: config.network,
			mvr: client.core.mvr,
		});
		const rawDryRun = await dryRunTransaction({ transaction, client });
		const { packageIds, unresolved } = await eventPackages;
		const dryRun = toJsonValue(rawDryRun);
		if (!isNonArrayRecord(dryRun)) {
			throw new TypeError('Expected a dry-run result object.');
		}
		const dryRunSummary = summarizeDryRun({
			dryRun: rawDryRun,
			context,
			coins: Object.values(config.sdk.coins),
			packageIds: sugarEventPackageIds({ resolved: packageIds, config: config.sdk }),
		});
		const errors = [
			...extractDryRunErrors(rawDryRun),
			...(unresolved.length > 0
				? [
						`Could not verify the Sugar package of ${unresolved.join(', ')} through MVR, so dry-run events of those types were not decoded. Retry the dry-run.`,
					]
				: []),
		];
		return {
			mode,
			network: config.network,
			config,
			summary,
			dryRun,
			dryRunSummary,
			...(errors.length > 0 ? { errors } : {}),
		};
	}

	const transactionBytesBase64 = await client.sugar.serializeTransactionToBase64({ transaction });
	return {
		mode,
		network: config.network,
		config,
		summary: summarizeTransaction(Transaction.from(transactionBytesBase64).getData(), context),
		transactionBytesBase64,
	};
}

/** Sign and submit a transaction with a local session-wallet signer. */
export async function executeSessionTransaction({
	transaction,
	client,
	signer,
}: {
	transaction: Transaction | Uint8Array;
	client: SugarClientBundle['client'];
	signer: Signer;
}): Promise<{
	error?: string | undefined;
	address: string;
	digest: string;
	status: 'success' | 'failed';
}> {
	const result = await client.signAndExecuteTransaction({
		transaction,
		signer,
		include: { effects: true },
	});
	const executed = result.$kind === 'Transaction' ? result.Transaction : result.FailedTransaction;
	const error = executed.status.error?.message;
	return {
		address: signer.toSuiAddress(),
		digest: executed.digest,
		status: executed.status.success ? ('success' as const) : ('failed' as const),
		...(error != null && error !== '' ? { error } : {}),
	};
}
