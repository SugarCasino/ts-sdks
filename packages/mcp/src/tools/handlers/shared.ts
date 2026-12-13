// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Keypair } from '@mysten/sui/cryptography';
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
import { resolvePlaySessionOwner } from '../../wallet/play-session.js';
import { loadPlaySessionSigners } from '../../wallet/session-storage.js';
import {
	verifiedPlaySessionBytes,
	verifiedSessionBytes,
} from '../../wallet/session-transaction.js';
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
 * given, with the play session key when `playSession` is, otherwise through a paired-wallet
 * approval request.
 */
export async function finishTransaction({
	mode,
	transaction,
	bundle,
	context,
	session,
	playSession,
}: {
	mode: Exclude<BuilderMode, 'read-only'>;
	transaction: Transaction;
	bundle: SugarClientBundle;
	context: TransactionSummaryContext;
	session?: (SessionAction & { walletId: string | undefined }) | undefined;
	/** The game whose `play_with_session` the play session key signs. */
	playSession?: { game: string; gamePackageName: string } | undefined;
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
	/** Signs and submits with a local key, once `verify` has accepted the built bytes. */
	const executeLocally = async ({
		wallet,
		signer,
		verify,
	}: {
		wallet: 'session' | 'play-session';
		signer: Keypair;
		verify: (built: {
			encoded: string | undefined;
			bundle: SugarClientBundle;
			sender: string;
			coinType: string;
		}) => Promise<Uint8Array>;
	}) => {
		const { coinType } = context;
		if (coinType == null) {
			throw new Error('Resolve the coin type before signing a session transaction.');
		}
		const bytes = await verify({
			encoded: built.transactionBytesBase64,
			bundle,
			sender: signer.toSuiAddress(),
			coinType,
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
			execution: { wallet, ...execution },
		});
	};
	if (playSession != null) {
		const signers = await loadPlaySessionSigners({
			network: bundle.config.network,
			owner: await resolvePlaySessionOwner({ bundle }),
		});
		const signer = signers.find((key) => key.toSuiAddress() === built.summary.sender);
		if (!signer) {
			throw new Error('The play session key is missing from secure storage.');
		}
		return executeLocally({
			wallet: 'play-session',
			signer,
			verify: (signed) => verifiedPlaySessionBytes({ ...signed, ...playSession }),
		});
	}
	if (session == null) {
		return requestBrowserExecution(built);
	}
	const { walletId, ...action } = session;
	return executeLocally({
		wallet: 'session',
		signer: await loadSessionSigner(walletId),
		verify: (signed) => verifiedSessionBytes({ ...signed, ...action }),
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
