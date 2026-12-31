// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import type { Game } from '@sugarcasino/sdk/games';
import { optionalOptions } from '@sugarcasino/sdk/utils';
import {
	buildTransactionResult,
	type BuildTransactionResult,
	executeSessionTransaction,
	type McpConfig,
	type SugarClientBundle,
	type SugarMcpConfigInput,
	type TransactionSummaryContext,
} from '../../runtime/index.js';
import { stringifyJson } from '../../utils/json.js';
import { createExecutionBridge, resolveWebOrigin } from '../../wallet/index.js';
import { loadPlaySessionSigners } from '../../wallet/play-session-keys.js';
import { verifiedPlaySessionBytes } from '../../wallet/play-session-transaction.js';
import { resolvePlaySessionOwner } from '../../wallet/play-session.js';
import type { ReadConfigInput } from '../schemas/index.js';
import type { BuilderMode } from '../schemas/shared.js';
import type { ReadOnlyPlan, ToolTextResult } from '../types.js';

export function asTextResponse(
	structuredContent: ToolTextResult['structuredContent'],
): ToolTextResult {
	return {
		content: [{ type: 'text', text: stringifyJson(structuredContent) }],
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

/**
 * Returns a built or dry-run transaction, or executes it: with the play session key when
 * `playSession` is given, otherwise through a paired-wallet approval request.
 */
export async function finishTransaction({
	mode,
	transaction,
	bundle,
	context,
	playSession,
}: {
	mode: Exclude<BuilderMode, 'read-only'>;
	transaction: Transaction;
	bundle: SugarClientBundle;
	context: TransactionSummaryContext;
	/** The game whose `play_with_session` the play session key signs. */
	playSession?: { game: Game; gamePackageName: string } | undefined;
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
	if (playSession == null) {
		return requestBrowserExecution(built);
	}
	const { coinType } = context;
	if (coinType == null) {
		throw new TypeError('Resolve the coin type before signing a session transaction.');
	}
	const signers = await loadPlaySessionSigners({
		network: bundle.config.network,
		owner: await resolvePlaySessionOwner({ bundle }),
	});
	const signer = signers.find((key) => key.toSuiAddress() === built.summary.sender);
	if (!signer) {
		throw new Error('The play session key is missing from this device.');
	}
	const bytes = await verifiedPlaySessionBytes({
		encoded: built.transactionBytesBase64,
		bundle,
		sender: signer.toSuiAddress(),
		coinType,
		...playSession,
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
		execution: { wallet: 'play-session', ...execution },
	});
}

/** The fields every read-only transaction plan starts with, in their output order. */
export function readOnlyPlanBase({
	config,
	plan,
}: {
	config: McpConfig;
	plan: ReadOnlyPlan['plan'];
}): Pick<ReadOnlyPlan, 'mode' | 'network' | 'config' | 'plan'> {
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
		throw new TypeError(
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
