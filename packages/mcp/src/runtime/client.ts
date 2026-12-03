// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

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
} from '@mysten/sui/utils';
import {
	sugar,
	type SugarClient,
	type SugarNetwork,
	SUPPORTED_SUI_NETWORKS,
} from '@sugarcasino/sdk';
import type { Game } from '@sugarcasino/sdk/games';
import { toJsonValue } from '../utils/json.js';
import { isNonArrayRecord } from '../utils/record.js';
import { requireChoice } from '../utils/validation.js';
import { readPersistedDefaultNetwork } from '../wallet/credentials.js';
import { sugarMvrName } from './defaults.js';
import {
	extractDryRunErrors,
	resolveSugarEventPackages,
	sugarEventPackageIds,
	summarizeDryRun,
} from './dry-run.js';
import { getProviderUrl } from './provider.js';
import { summarizeDryRunTransaction, summarizeTransaction } from './summary.js';
import type {
	BuilderMode,
	BuildTransactionResult,
	McpConfig,
	RawDryRunResult,
	SugarMcpConfigInput,
	TransactionSummaryContext,
} from './types.js';

type PackageKey = keyof McpConfig['sdk']['packageIds'];
type ResolvablePackage = Game | 'referral' | 'nftV1' | 'core';

const SUGAR_PACKAGE_KEYS: Record<ResolvablePackage, PackageKey> = {
	coinflip: 'coinflip',
	core: 'core',
	keno: 'keno',
	limbo: 'limbo',
	nftV1: 'nftV1',
	plinko: 'plinko',
	range: 'range',
	referral: 'referral',
	soccer: 'soccer',
	wheel: 'wheel',
	'pvp-coinflip': 'pvpCoinflip',
};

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

export function getSugarPackageId({
	config,
	pkg,
}: {
	config: McpConfig;
	pkg: ResolvablePackage;
}): string {
	// nftV1 has no MVR fallback; its package id comes from the SDK config.
	const packageId =
		config.sdk.packageIds[SUGAR_PACKAGE_KEYS[pkg]] ??
		(pkg === 'nftV1' ? undefined : sugarMvrName(pkg));
	if (packageId == null || packageId === '') {
		throw new RangeError(`Missing Sugar package id for ${pkg}.`);
	}
	return packageId;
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
