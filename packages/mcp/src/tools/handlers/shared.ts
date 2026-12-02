// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { isValidStructTag, normalizeStructTag, parseStructTag } from '@mysten/sui/utils';
import { type Game, GAMES } from '@sugarcasino/sdk/games';
import {
	type BuilderMode,
	buildTransactionResult,
	type BuildTransactionResult,
	executeSessionTransaction,
	type McpConfig,
	type ReadConfigResult,
	type ReadOnlyPlan,
	resolveDefaultCoinType,
	resolveOwnerAddress,
	type SugarClientBundle,
	type SugarMcpConfigInput,
	type ToolTextResult,
	type TransactionSummaryContext,
} from '../../runtime/index.js';
import { formatBaseUnitAmount, isAmountFieldName, isRecord } from '../../utils/index.js';
import { optionalOptions } from '../../utils/options.js';
import { requireString } from '../../utils/validation.js';
import {
	createExecutionBridge,
	loadCredentials,
	loadSessionSigner,
	loadSessionWallet,
	resolveWebOrigin,
} from '../../wallet/index.js';
import { verifiedSessionBytes } from '../../wallet/session-transaction.js';
import { TOOL_NAMES } from '../names.js';
import type { ReadConfigInput, TransactionToolInput } from '../schemas/index.js';

const MAX_COIN_SYMBOL_LENGTH = 16;

export const GAME_LABELS = {
	coinflip: 'Coinflip',
	keno: 'Keno',
	limbo: 'Limbo',
	plinko: 'Plinko',
	range: 'Range',
	soccer: 'Soccer',
	wheel: 'Wheel',
	'pvp-coinflip': 'PvP Coinflip',
} as const satisfies Record<Game, string>;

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

const SUGAR_PACKAGE_FALLBACKS: Partial<Record<ResolvablePackage, string>> = {
	coinflip: '@suigar/coinflip',
	core: '@suigar/core',
	keno: '@suigar/keno',
	limbo: '@suigar/limbo',
	plinko: '@suigar/plinko',
	range: '@suigar/range',
	referral: '@suigar/referral',
	soccer: '@suigar/soccer',
	wheel: '@suigar/wheel',
	'pvp-coinflip': '@suigar/pvp-coinflip',
};

const GAME_TO_TOOLS = {
	coinflip: [TOOL_NAMES.buildCoinflipTransaction],
	keno: [TOOL_NAMES.buildKenoTransaction],
	limbo: [TOOL_NAMES.buildLimboTransaction],
	plinko: [TOOL_NAMES.buildPlinkoTransaction],
	range: [TOOL_NAMES.buildRangeTransaction],
	soccer: [TOOL_NAMES.buildSoccerTransaction],
	wheel: [TOOL_NAMES.buildWheelTransaction],
	'pvp-coinflip': [
		TOOL_NAMES.buildPvpCoinflipCreateTransaction,
		TOOL_NAMES.buildPvpCoinflipJoinTransaction,
		TOOL_NAMES.buildPvpCoinflipCancelTransaction,
	],
} as const satisfies Record<Game, ReadonlyArray<string>>;

function json(value: unknown): string {
	return JSON.stringify(
		value,
		(_key, item: unknown) => (typeof item === 'bigint' ? item.toString() : item),
		2,
	);
}

export function asTextResponse(
	structuredContent: ToolTextResult['structuredContent'],
): ToolTextResult {
	return {
		content: [{ type: 'text', text: json(structuredContent) }],
		structuredContent,
	};
}

async function requestBrowserExecution(built: BuildTransactionResult): Promise<ToolTextResult> {
	const { config } = built;
	const execution = await createExecutionBridge({
		network: config.network,
		webOrigin: resolveWebOrigin({ network: config.network }),
		transactionBytesBase64: built.transactionBytesBase64 ?? '',
		summary: built.summary,
	});
	return asTextResponse({
		mode: 'execute',
		network: config.network,
		config,
		summary: built.summary,
		execution: { ...execution, status: 'pending' },
	});
}

/** The Move call a session-wallet transaction must contain before MCP signs it. */
type SessionAction = Omit<
	Parameters<typeof verifiedSessionBytes>[0],
	'encoded' | 'bundle' | 'sender' | 'coinType'
>;

/**
 * Returns a built or dry-run transaction, or executes it: with the session wallet when `session` is
 * given, otherwise through a paired-wallet approval request.
 */
export async function finishTransaction({
	mode,
	transaction,
	bundle,
	context,
	session,
}: {
	mode: Exclude<BuilderMode, 'read-only'>;
	transaction: Transaction;
	bundle: SugarClientBundle;
	context: TransactionSummaryContext;
	session?: (SessionAction & { walletId: string | undefined }) | undefined;
}): Promise<ToolTextResult> {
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
	if (session == null) {
		return requestBrowserExecution(built);
	}
	if (context.coinType == null) {
		throw new Error('Resolve the coin type before signing a session transaction.');
	}
	const { walletId, ...action } = session;
	const signer = await loadSessionSigner(walletId);
	const bytes = await verifiedSessionBytes({
		encoded: built.transactionBytesBase64,
		bundle,
		sender: signer.toSuiAddress(),
		coinType: context.coinType,
		...action,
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

export function resolveCoinMetadata({
	config,
	coinType,
}: {
	config: McpConfig;
	coinType?: string | undefined;
}) {
	const resolvedCoinType = resolveDefaultCoinType({ config, coinType });
	const coin = Object.values(config.sdk.coins).find(
		(metadata) => metadata.coinType === resolvedCoinType,
	);

	return { coinType: resolvedCoinType, decimals: coin?.decimals };
}

export function coinMetadataForAmount(input: { config: McpConfig; coinType?: string | undefined }) {
	const { coinType, decimals } = resolveCoinMetadata(input);

	if (decimals == null) {
		throw new RangeError(
			`Unable to resolve decimals for coin type ${coinType}. Use a coin type configured in the Sugar extension config under "coins.sui" or "coins.usdc" before using currency-denominated amounts.`,
		);
	}

	return {
		coinType,
		decimals,
	};
}

function formatGameParameterValue({
	key,
	value,
	decimals,
}: {
	key: string;
	value: unknown;
	decimals: number;
}): unknown {
	if (Array.isArray(value)) {
		return value.map((item) => formatGameParameterValue({ key, value: item, decimals }));
	}
	if (isRecord(value)) {
		return formatGameParameters({
			parameters: value,
			decimals,
		});
	}
	return isAmountFieldName(key) &&
		(typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint')
		? {
				raw: String(value),
				display: formatBaseUnitAmount({ value, decimals }),
			}
		: value;
}

export function formatGameParameters({
	parameters,
	decimals,
}: {
	parameters: Record<string, unknown>;
	decimals: number;
}): Record<string, unknown> {
	const formatted: Record<string, ReturnType<typeof formatGameParameterValue>> = {};
	for (const key of Object.keys(parameters)) {
		formatted[key] = formatGameParameterValue({ key, value: parameters[key], decimals });
	}
	return formatted;
}

/** The fields every read-only transaction plan starts with, in their output order. */
export function readOnlyPlanBase(
	config: McpConfig,
	plan: ReadOnlyPlan['plan'],
): Pick<ReadOnlyPlan, 'mode' | 'network' | 'config' | 'plan'> {
	return { mode: 'read-only', network: config.network, config, plan };
}

export function getMode(mode: BuilderMode | undefined): BuilderMode {
	return mode ?? 'build';
}

/** A wallet signs execute requests, so they must use the trusted SDK configuration and provider. */
export function assertTrustedExecutionConfig({
	mode,
	input,
}: {
	mode: BuilderMode;
	input: ReadConfigInput;
}): void {
	if (mode === 'execute' && (input.config != null || input.providerUrl != null)) {
		throw new Error(
			'Execute mode uses the trusted Sugar SDK configuration and network provider. Remove config and providerUrl, or use mode "build" to inspect a custom configuration.',
		);
	}
}

export function getConfigInput(input: ReadConfigInput): SugarMcpConfigInput {
	const config = input.config;
	return {
		network: input.network,
		providerUrl: input.providerUrl,
		config:
			config &&
			optionalOptions({
				packageIds: config.packageIds && optionalOptions(config.packageIds),
				objectIds: config.objectIds && optionalOptions(config.objectIds),
				coins:
					config.coins &&
					optionalOptions({
						sui: config.coins.sui && optionalOptions(config.coins.sui),
						usdc: config.coins.usdc && optionalOptions(config.coins.usdc),
					}),
			}),
		partner: input.partner,
	};
}

function coinSymbol(coinType: string): string {
	let name = coinType;
	try {
		name = parseStructTag(coinType).name;
	} catch {
		// Show the raw type, bounded like on-chain symbols.
	}
	return onChainSymbol(name);
}

/** Anyone can publish coin metadata, so keep only a short single-line symbol for tool results. */
function onChainSymbol(symbol: string): string {
	return symbol.replaceAll(/[\p{Cc}\p{Cf}\s]+/gu, '').slice(0, MAX_COIN_SYMBOL_LENGTH);
}

/**
 * On-chain text for tool results: control and format characters become spaces, and the length is
 * bounded.
 */
export function onChainText(value: string, maxLength: number): string {
	const text = value.replaceAll(/[\p{Cc}\p{Cf}]+/gu, ' ').trim();
	return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

export async function resolveCoinDisplayMetadata({
	coinType,
	bundle,
	lookup = true,
	signal,
}: {
	coinType: string;
	bundle: SugarClientBundle;
	/** Whether an unconfigured coin type may be looked up on-chain. */
	lookup?: boolean | undefined;
	signal?: AbortSignal | undefined;
}): Promise<{ decimals: number | undefined; symbol: string }> {
	const canonicalType = isValidStructTag(coinType) ? normalizeStructTag(coinType) : coinType;
	const configuredCoin = Object.values(bundle.config.sdk.coins).find(
		(coin) => coin.coinType === canonicalType,
	);
	if (configuredCoin) {
		return {
			decimals: configuredCoin.decimals,
			symbol: coinSymbol(coinType),
		};
	}

	if (!lookup) {
		return { decimals: undefined, symbol: coinSymbol(coinType) };
	}
	try {
		const { coinMetadata } = await bundle.client.core.getCoinMetadata({
			coinType,
			...optionalOptions({ signal }),
		});
		if (coinMetadata) {
			return {
				decimals: coinMetadata.decimals,
				symbol: onChainSymbol(coinMetadata.symbol) || coinSymbol(coinType),
			};
		}
	} catch {
		// A missing metadata object should not prevent the wallet from being read.
	}

	return { decimals: undefined, symbol: coinSymbol(coinType) };
}

export async function resolveTransactionOwner({
	input,
	operation,
	bundle,
}: {
	operation: 'games' | 'SweetHouse transactions';
	input: Pick<TransactionToolInput, 'mode' | 'executionWallet' | 'owner' | 'sessionWalletId'>;
	bundle: SugarClientBundle;
}): Promise<string> {
	if (getMode(input.mode) !== 'execute' || input.executionWallet !== 'session') {
		return resolveOwnerAddress({
			owner: requireString({ value: input.owner, fieldName: 'owner' }),
			bundle,
		});
	}

	const sessionWallet = await loadSessionWallet(input.sessionWalletId);
	if (!sessionWallet) {
		throw new Error(
			`No session wallet exists. Call "${TOOL_NAMES.setupSessionWallet}" first, then fund its address before executing ${operation}.`,
		);
	}
	const sessionAddress = (await loadSessionSigner(input.sessionWalletId)).toSuiAddress();
	if (sessionWallet.address !== sessionAddress) {
		throw new Error(
			`The saved session wallet address does not match its keychain signer. Recover the intended wallet with "${TOOL_NAMES.setupSessionWallet}" before executing ${operation}.`,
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

export async function resolveWalletOwner({
	input,
	bundle,
}: {
	input: {
		owner?: string | undefined;
		sessionWalletId?: string | undefined;
	};
	bundle: SugarClientBundle;
}): Promise<string> {
	if (input.owner != null && input.owner !== '') {
		return resolveOwnerAddress({ owner: input.owner, bundle });
	}
	if (input.sessionWalletId != null && input.sessionWalletId !== '') {
		const sessionWallet = await loadSessionWallet(input.sessionWalletId);
		if (!sessionWallet) {
			throw new Error('No local session wallet exists with that ID.');
		}
		return sessionWallet.address;
	}
	const credentials = await loadCredentials();
	const profile = credentials.profiles[bundle.config.network];
	if (!profile) {
		throw new Error(
			`No wallet is connected for ${bundle.config.network}. Call "${TOOL_NAMES.sugarLogin}" first.`,
		);
	}
	return profile.address;
}

export function supportedGames(): ReadConfigResult['supportedGames'] {
	return GAMES.map((id) => ({
		id,
		label: GAME_LABELS[id],
		tools: [...GAME_TO_TOOLS[id]],
	}));
}

export function supportedFeatures(): ReadConfigResult['supportedFeatures'] {
	return [
		{
			id: 'nfts' as const,
			label: 'NFTs',
			tools: [TOOL_NAMES.listNfts, TOOL_NAMES.buildNftV1MintTransaction],
		},
		{
			id: 'referrals' as const,
			label: 'Referrals',
			tools: [
				TOOL_NAMES.getReferralCommission,
				TOOL_NAMES.getReferralLevelUpUsdRewards,
				TOOL_NAMES.buildReferralCommissionClaimTransaction,
				TOOL_NAMES.buildReferralLevelUpUsdRewardsClaimTransaction,
			],
		},
		{
			id: 'sweethouse' as const,
			label: 'SweetHouse',
			tools: [
				TOOL_NAMES.buildSweetHouseDepositTransaction,
				TOOL_NAMES.buildSweetHouseRedeemRequestTransaction,
				TOOL_NAMES.buildSweetHouseClaimOwnRedeemRequestAfterDelayTransaction,
			],
		},
	];
}

export function getSugarPackageId({
	config,
	pkg,
}: {
	config: McpConfig;
	pkg: ResolvablePackage;
}): string {
	const packageId = config.sdk.packageIds[SUGAR_PACKAGE_KEYS[pkg]] ?? SUGAR_PACKAGE_FALLBACKS[pkg];
	if (packageId == null || packageId === '') {
		throw new RangeError(`Missing Sugar package id for ${pkg}.`);
	}
	return packageId;
}
