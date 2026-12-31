// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SuiGrpcClient } from '@mysten/sui/grpc';
import { TransactionDataBuilder } from '@mysten/sui/transactions';
import { fromBase64, normalizeSuiAddress } from '@mysten/sui/utils';
import type { SugarNetwork } from '@sugarcasino/sdk';
import { getProviderUrl } from '../runtime/provider.js';
import { TOOL_NAMES } from '../tools/names.js';
import {
	EXECUTION_REQUEST_ID_BYTES,
	randomHex,
	WALLET_STATE_TOKEN_BYTES,
} from '../utils/crypto.js';
import { onChainText } from '../utils/text.js';
import { normalizeWalletAddress } from '../utils/validation.js';
import {
	type BridgeOptions,
	bridgePageUrl,
	createLoopbackServer,
	hasQueryState,
	isCallback,
	isJson,
	readCallback,
	resolveBridgeOptions,
	respond,
} from './bridge.js';
import { loadCredentials } from './credentials.js';
import { asyncRequestListener, loopbackOrigin } from './loopback.js';

export type ExecutionStatus = {
	requestId: string;
	network: SugarNetwork;
	status: 'pending' | 'unconfirmed' | 'approved' | 'rejected' | 'failed' | 'expired';
	digest?: string | undefined;
	error?: string | undefined;
};

type ReceiptLookup = { network: SugarNetwork; sender: string; digest: string; checking: boolean };

export const MAX_WALLET_ERROR_LENGTH: number = 200;

/** How long finished or unconfirmed execution statuses stay available to `get_execution_status`. */
export const EXECUTION_RETENTION_MS: number = 60 * 60_000;
const EXECUTIONS: Map<string, { execution: ExecutionStatus; updatedAt: number }> = new Map();

const RECEIPT_RECHECK_TIMEOUT_MS = 2000;

const unconfirmedReceipts = new Map<string, ReceiptLookup>();

/**
 * Records a status and drops requests not updated within the retention window. Pending requests
 * expire with their bridge, so only they are kept.
 */
function setExecution(execution: ExecutionStatus): void {
	const now = Date.now();
	for (const [requestId, entry] of EXECUTIONS) {
		if (entry.execution.status !== 'pending' && now - entry.updatedAt > EXECUTION_RETENTION_MS) {
			EXECUTIONS.delete(requestId);
			unconfirmedReceipts.delete(requestId);
		}
	}
	EXECUTIONS.set(execution.requestId, { execution, updatedAt: now });
}

/** Bounds the wallet-reported failure text, which reaches the MCP client through execution status. */
function walletError(value: unknown): string {
	if (typeof value !== 'string') {
		return 'Wallet approval failed';
	}
	return onChainText({ value, maxLength: MAX_WALLET_ERROR_LENGTH }) || 'Wallet approval failed';
}

export function getExecutionStatus(requestId: string): ExecutionStatus | null {
	return EXECUTIONS.get(requestId)?.execution ?? null;
}

async function checkReceipt({
	requestId,
	timeout = RECEIPT_RECHECK_TIMEOUT_MS,
}: {
	requestId: string;
	timeout?: number;
}): Promise<void> {
	const receipt = unconfirmedReceipts.get(requestId);
	if (!receipt || receipt.checking) {
		return;
	}
	receipt.checking = true;
	try {
		const { network, digest, sender } = receipt;
		const client = new SuiGrpcClient({ network, baseUrl: getProviderUrl({ network }) });
		const result = await client.core.waitForTransaction({ digest, timeout });
		const tx = result.Transaction ?? result.FailedTransaction;
		setExecution(
			tx.digest === digest && tx.sender === sender && tx.status.success
				? { requestId, network, status: 'approved', digest }
				: {
						requestId,
						network,
						status: 'failed',
						digest,
						error: 'On-chain execution did not confirm the requested wallet transaction.',
					},
		);
		unconfirmedReceipts.delete(requestId);
	} catch {
		// Keep the digest available for another receipt lookup after a provider failure.
	} finally {
		receipt.checking = false;
	}
}

export async function refreshExecutionStatus(requestId: string): Promise<ExecutionStatus | null> {
	await checkReceipt({ requestId });
	return getExecutionStatus(requestId);
}

export async function createExecutionBridge({
	network,
	webOrigin,
	transactionBytesBase64,
	summary,
	...bridgeOptions
}: {
	network: SugarNetwork;
	webOrigin: string;
	transactionBytesBase64: string;
	summary: unknown;
} & BridgeOptions): Promise<{ requestId: string; approvalUrl?: string | undefined }> {
	const options = resolveBridgeOptions(bridgeOptions);
	const credentials = await loadCredentials();
	const profile = credentials.profiles[network];
	if (!profile) {
		throw new Error(
			`No wallet is connected for ${network}. Call "${TOOL_NAMES.sugarLogin}" first.`,
		);
	}
	const bytes = fromBase64(transactionBytesBase64);
	const { sender } = TransactionDataBuilder.fromBytes(bytes);
	const normalizedSender = sender == null ? null : normalizeSuiAddress(sender);
	if (normalizedSender == null || normalizedSender !== normalizeSuiAddress(profile.address)) {
		throw new RangeError(
			`Transaction sender must match the paired wallet address on ${network}. Use the paired address as "owner" or call "${TOOL_NAMES.sugarLogin}" to pair the intended wallet.`,
		);
	}
	const state = randomHex(WALLET_STATE_TOKEN_BYTES);
	const expectedDigest = TransactionDataBuilder.getDigestFromBytes(bytes);
	const requestId = randomHex(EXECUTION_REQUEST_ID_BYTES);
	const identity = { requestId, network };
	const loopback = await createLoopbackServer(webOrigin);
	const { server, port, close, closeAfterResponse } = loopback;
	setExecution({ ...identity, status: 'pending' });

	const deadline = Date.now() + options.timeoutMs;
	const expire = setTimeout(() => {
		if (getExecutionStatus(requestId)?.status === 'pending') {
			setExecution({ ...identity, status: 'expired' });
		}
		close();
	}, options.timeoutMs).unref();
	server.on(
		'request',
		asyncRequestListener(async (request, response) => {
			const url = new URL(request.url ?? '/', loopbackOrigin(port));
			if (!loopback.authorize({ request, response })) {
				return;
			}
			if (!hasQueryState({ url, state }) && request.method === 'GET') {
				respond({ response, status: 403, body: { error: 'Invalid approval state' } });
				return;
			}
			if (request.method === 'GET' && url.pathname === '/request') {
				loopback.disposeLauncher();
				respond({
					response,
					status: 200,
					body: {
						requestId,
						network,
						address: profile.address,
						transactionBytesBase64,
						summary,
					},
				});
				return;
			}
			if (!isCallback({ request, url }) || !isJson(request)) {
				respond({ response, status: 404, body: { error: 'Not found' } });
				return;
			}
			try {
				const payload = await readCallback({ request, maxBodyBytes: options.maxBodyBytes, state });
				if (payload == null || normalizeWalletAddress(payload['address']) !== profile.address) {
					respond({ response, status: 403, body: { error: 'Invalid approval callback' } });
					return;
				}
				const digest = payload['digest'];
				const rejected = payload['rejected'] === true;
				const statusBeforeCallback = getExecutionStatus(requestId);
				if (
					statusBeforeCallback?.digest === expectedDigest &&
					digest === expectedDigest &&
					!rejected
				) {
					respond({ response, status: 200, body: { ok: true } });
					return;
				}
				if (statusBeforeCallback?.status !== 'pending') {
					respond({ response, status: 409, body: { error: 'Approval already processed' } });
					return;
				}
				if (typeof digest === 'string' && !rejected) {
					if (digest !== expectedDigest) {
						respond({ response, status: 400, body: { error: 'Transaction digest mismatch' } });
						return;
					}
					setExecution({ ...identity, status: 'unconfirmed', digest: expectedDigest });
					unconfirmedReceipts.set(requestId, {
						network,
						sender: normalizedSender,
						digest: expectedDigest,
						checking: false,
					});
					respond({ response, status: 200, body: { ok: true } });
					await checkReceipt({ requestId, timeout: Math.max(1, deadline - Date.now()) });
					if (getExecutionStatus(requestId)?.status !== 'unconfirmed') {
						clearTimeout(expire);
						close();
					}
					return;
				}
				const status: ExecutionStatus = rejected
					? { ...identity, status: 'rejected' }
					: {
							...identity,
							status: 'failed',
							error: walletError(payload['error']),
						};
				setExecution(status);
				clearTimeout(expire);
				respond({ response, status: 200, body: { ok: true } });
				closeAfterResponse();
			} catch {
				respond({ response, status: 400, body: { error: 'Invalid request' } });
			}
		}),
	);
	const url = bridgePageUrl({ webOrigin, path: '/approval', port, state });
	const approvalUrl = url.toString();
	// The URL carries the bridge state, so it reaches the caller only when the browser could not open it.
	const opened = await loopback.open({ url: approvalUrl, shouldOpen: options.open });
	return opened ? { requestId } : { requestId, approvalUrl };
}
