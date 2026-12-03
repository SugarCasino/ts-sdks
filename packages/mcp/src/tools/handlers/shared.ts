// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { optionalOptions } from '@sugarcasino/sdk/utils';
import {
	type BuilderMode,
	buildTransactionResult,
	type BuildTransactionResult,
	executeSessionTransaction,
	type McpConfig,
	type ReadOnlyPlan,
	type SugarClientBundle,
	type SugarMcpConfigInput,
	type ToolTextResult,
	type TransactionSummaryContext,
} from '../../runtime/index.js';
import { createExecutionBridge, loadSessionSigner, resolveWebOrigin } from '../../wallet/index.js';
import { verifiedSessionBytes } from '../../wallet/session-transaction.js';
import type { ReadConfigInput } from '../schemas/index.js';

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
