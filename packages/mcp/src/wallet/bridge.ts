// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { TransactionDataBuilder } from '@mysten/sui/transactions';
import { fromBase64, normalizeSuiAddress } from '@mysten/sui/utils';
import type { SugarNetwork } from '@sugarcasino/sdk';
import { getProviderUrl } from '../runtime/client.js';
import { TOOL_NAMES } from '../tools/names.js';
import {
	EXECUTION_REQUEST_ID_BYTES,
	randomHex,
	sameState,
	WALLET_STATE_TOKEN_BYTES,
} from '../utils/crypto.js';
import { isNonArrayRecord } from '../utils/record.js';
import {
	clearCredentials,
	loadCredentials,
	normalizeWalletAddress,
	removeProfile,
	saveProfile,
	type WalletProfile,
} from './credentials.js';
import { type BrowserLaunch, openPrivateUrl } from './launch.js';
import {
	asyncRequestListener,
	createLoopbackHttpServer,
	getLoopbackServerPort,
	LOOPBACK_HOST,
	loopbackOrigin,
} from './loopback.js';
import { MAX_TIMEOUT_MS, resolvePositiveInteger } from './utils.js';

export const DEFAULT_TIMEOUT_MS: number = 5 * 60_000;
export const DEFAULT_MAX_BODY_BYTES: number = 16 * 1024;
export const MAX_BODY_BYTES: number = 1024 * 1024;
export const BRIDGE_TIMEOUT_MS_ENV: string = 'SUGAR_MCP_BRIDGE_TIMEOUT_MS';
export const BRIDGE_MAX_BODY_BYTES_ENV: string = 'SUGAR_MCP_BRIDGE_MAX_BODY_BYTES';
const BRIDGE_CLOSE_DELAY_MS = 100;
export const MAX_WALLET_ERROR_LENGTH: number = 200;

export type BridgeOptions = {
	timeoutMs?: number | undefined;
	maxBodyBytes?: number | undefined;
	open?: boolean | undefined;
};

export type LoginBridge = {
	url: string;
	done: Promise<WalletProfile>;
	close: () => void;
};
export type LogoutBridge = {
	url: string;
	done: Promise<{ network?: SugarNetwork | undefined; all: boolean }>;
	close: () => void;
};
export type ExecutionStatus = {
	requestId: string;
	network: SugarNetwork;
	status: 'pending' | 'unconfirmed' | 'approved' | 'rejected' | 'failed' | 'expired';
	digest?: string | undefined;
	error?: string | undefined;
};
/** How long finished or unconfirmed execution statuses stay available to `get_execution_status`. */
export const EXECUTION_RETENTION_MS: number = 60 * 60_000;
const EXECUTIONS: Map<string, { execution: ExecutionStatus; updatedAt: number }> = new Map();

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
	const text = value.replaceAll(/[\p{Cc}\p{Cf}]+/gu, ' ').trim();
	if (text === '') {
		return 'Wallet approval failed';
	}
	return text.length > MAX_WALLET_ERROR_LENGTH
		? `${text.slice(0, MAX_WALLET_ERROR_LENGTH)}…`
		: text;
}

export function getExecutionStatus(requestId: string): ExecutionStatus | null {
	return EXECUTIONS.get(requestId)?.execution ?? null;
}

type ReceiptLookup = { network: SugarNetwork; sender: string; digest: string; checking: boolean };
const unconfirmedReceipts = new Map<string, ReceiptLookup>();

const RECEIPT_RECHECK_TIMEOUT_MS = 2000;

async function checkReceipt(
	requestId: string,
	timeout = RECEIPT_RECHECK_TIMEOUT_MS,
): Promise<void> {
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
	await checkReceipt(requestId);
	return getExecutionStatus(requestId);
}

function resolveBridgeOptions(options: BridgeOptions = {}): {
	timeoutMs: number;
	maxBodyBytes: number;
	open: boolean;
} {
	return {
		timeoutMs: resolvePositiveInteger({
			value: options.timeoutMs ?? process.env[BRIDGE_TIMEOUT_MS_ENV],
			name: 'Bridge timeout',
			defaultValue: DEFAULT_TIMEOUT_MS,
			max: MAX_TIMEOUT_MS,
		}),
		maxBodyBytes: resolvePositiveInteger({
			value: options.maxBodyBytes ?? process.env[BRIDGE_MAX_BODY_BYTES_ENV],
			name: 'Maximum bridge request body size',
			defaultValue: DEFAULT_MAX_BODY_BYTES,
			max: MAX_BODY_BYTES,
		}),
		open: options.open ?? true,
	};
}

function readBody({
	request,
	maxBodyBytes,
}: {
	request: IncomingMessage;
	maxBodyBytes: number;
}): Promise<string> {
	return new Promise<string>((resolve, reject) => {
		const decoder = new TextDecoder();
		let body = '';
		let length = 0;
		request.on('data', (chunk: Uint8Array) => {
			length += chunk.length;
			if (length > maxBodyBytes) {
				request.destroy();
				reject(new RangeError('Request body is too large.'));
				return;
			}
			body += decoder.decode(chunk, { stream: true });
		});
		request.on('end', () => {
			resolve(body + decoder.decode());
		});
		request.on('error', reject);
	});
}

function isCallback(request: IncomingMessage, url: URL): boolean {
	return request.method === 'POST' && url.pathname === '/callback';
}

function isJson(request: IncomingMessage): boolean {
	return request.headers['content-type']?.startsWith('application/json') === true;
}

function hasQueryState(url: URL, state: string): Promise<boolean> {
	return sameState(url.searchParams.get('state') ?? '', state);
}

/** Reads a JSON object callback, or returns null when its `state` does not match the bridge. */
async function readCallback({
	request,
	maxBodyBytes,
	state,
}: {
	request: IncomingMessage;
	maxBodyBytes: number;
	state: string;
}): Promise<Record<string, unknown> | null> {
	const payload: unknown = JSON.parse(await readBody({ request, maxBodyBytes }));
	if (!isNonArrayRecord(payload)) {
		throw new TypeError('Expected a JSON object.');
	}
	return typeof payload['state'] === 'string' && (await sameState(payload['state'], state))
		? payload
		: null;
}

function respond({
	response,
	status,
	body,
}: {
	response: ServerResponse;
	status: number;
	body: unknown;
}): void {
	response.writeHead(status, {
		'content-type': 'application/json',
		'cache-control': 'no-store',
	});
	response.end(JSON.stringify(body));
}

async function createLoopbackServer(webOrigin: string): Promise<{
	server: Server;
	port: number;
	close: () => void;
	authorize: (input: { request: IncomingMessage; response: ServerResponse }) => boolean;
	disposeLauncher: () => void;
	/** Opens the URL in the browser and reports whether it did. */
	open: (input: { url: string; shouldOpen: boolean }) => Promise<boolean>;
}> {
	const server = createLoopbackHttpServer();
	let launch: BrowserLaunch | undefined;
	await new Promise<void>((resolve) => {
		server.listen(0, LOOPBACK_HOST, resolve);
	});
	const port = getLoopbackServerPort(server);
	const allowedHost = `${LOOPBACK_HOST}:${port}`;
	const authorize = ({
		request,
		response,
	}: {
		request: IncomingMessage;
		response: ServerResponse;
	}) => {
		response.setHeader('access-control-allow-origin', webOrigin);
		response.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
		response.setHeader('access-control-allow-headers', 'content-type');
		response.setHeader('vary', 'origin');
		if (
			(request.headers.host ?? '').toLowerCase() !== allowedHost ||
			request.headers.origin !== webOrigin
		) {
			respond({ response, status: 403, body: { error: 'Forbidden' } });
			return false;
		}
		if (request.method === 'OPTIONS') {
			if (request.headers['access-control-request-private-network'] === 'true') {
				response.setHeader('access-control-allow-private-network', 'true');
			}
			response.writeHead(204).end();
			return false;
		}
		return true;
	};
	return {
		server,
		port,
		close: () => {
			server.close();
		},
		authorize,
		// Called only after the page proves it holds the state, so another local process cannot remove the launcher first.
		disposeLauncher: () => {
			launch?.dispose();
		},
		open: async ({ url, shouldOpen }) => {
			if (!shouldOpen) {
				return false;
			}
			try {
				launch = await openPrivateUrl(url);
				server.once('close', launch.dispose);
				return true;
			} catch {
				return false;
			}
		},
	};
}

export async function createLoginBridge({
	network,
	webOrigin,
	...bridgeOptions
}: {
	network: SugarNetwork;
	webOrigin: string;
} & BridgeOptions): Promise<LoginBridge> {
	const options = resolveBridgeOptions(bridgeOptions);
	const state = randomHex(WALLET_STATE_TOKEN_BYTES);
	const loopback = await createLoopbackServer(webOrigin);
	const { server, port, close } = loopback;
	let preflight = false;
	let completed = false;
	const { promise: done, resolve, reject } = Promise.withResolvers<WalletProfile>();
	const timeout = setTimeout(() => {
		close();
		reject(new Error('Wallet login expired. Start login again.'));
	}, options.timeoutMs).unref();

	server.on(
		'request',
		asyncRequestListener(async (request, response) => {
			if (!loopback.authorize({ request, response })) {
				return;
			}
			if (completed) {
				respond({ response, status: 410, body: { error: 'Login already completed' } });
				return;
			}
			const url = new URL(request.url ?? '/', loopbackOrigin(port));
			if (request.method === 'GET' && url.pathname === '/handshake') {
				if (!(await hasQueryState(url, state))) {
					respond({ response, status: 403, body: { ok: false, error: 'Invalid pairing state' } });
					return;
				}
				preflight = true;
				loopback.disposeLauncher();
				respond({ response, status: 200, body: { ok: true, network } });
				return;
			}
			if (!isCallback(request, url)) {
				respond({ response, status: 404, body: { error: 'Not found' } });
				return;
			}
			if (!isJson(request)) {
				respond({ response, status: 415, body: { error: 'Expected JSON' } });
				return;
			}
			try {
				const payload = await readCallback({ request, maxBodyBytes: options.maxBodyBytes, state });
				if (payload == null) {
					respond({ response, status: 403, body: { error: 'Invalid pairing state' } });
					return;
				}
				const address = normalizeWalletAddress(payload['address']);
				if (
					!preflight ||
					address == null ||
					(payload['walletType'] !== 'wallet' && payload['walletType'] !== 'zklogin')
				) {
					respond({ response, status: 400, body: { error: 'Invalid wallet callback' } });
					return;
				}
				preflight = false;
				// Claim the login before saving so a concurrent handshake cannot save a second profile.
				completed = true;
				const profile: WalletProfile = {
					address,
					walletType: payload['walletType'],
					frontendOrigin: webOrigin,
					connectedAt: new Date().toISOString(),
				};
				await saveProfile({ network, profile });
				clearTimeout(timeout);
				respond({ response, status: 200, body: { ok: true } });
				resolve(profile);
				setTimeout(close, BRIDGE_CLOSE_DELAY_MS).unref();
			} catch {
				completed = false;
				respond({ response, status: 400, body: { error: 'Invalid request' } });
			}
		}),
	);

	const url = new URL('/connection', webOrigin);
	url.searchParams.set('port', String(port));
	url.searchParams.set('state', state);
	url.searchParams.set('action', 'login');
	const bridgeUrl = url.toString();
	await loopback.open({ url: bridgeUrl, shouldOpen: options.open });
	return { url: bridgeUrl, done, close };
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
		throw new Error(
			`Transaction sender must match the paired wallet address on ${network}. Use the paired address as "owner" or call "${TOOL_NAMES.sugarLogin}" to pair the intended wallet.`,
		);
	}
	const state = randomHex(WALLET_STATE_TOKEN_BYTES);
	const expectedDigest = TransactionDataBuilder.getDigestFromBytes(bytes);
	const requestId = randomHex(EXECUTION_REQUEST_ID_BYTES);
	const identity = { requestId, network };
	const loopback = await createLoopbackServer(webOrigin);
	const { server, port, close } = loopback;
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
			if (!(await hasQueryState(url, state)) && request.method === 'GET') {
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
			if (!isCallback(request, url) || !isJson(request)) {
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
					await checkReceipt(requestId, Math.max(1, deadline - Date.now()));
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
				setTimeout(close, BRIDGE_CLOSE_DELAY_MS).unref();
			} catch {
				respond({ response, status: 400, body: { error: 'Invalid request' } });
			}
		}),
	);
	const url = new URL('/approval', webOrigin);
	url.searchParams.set('port', String(port));
	url.searchParams.set('state', state);
	const approvalUrl = url.toString();
	// The URL carries the bridge state, so it reaches the caller only when the browser could not open it.
	const opened = await loopback.open({ url: approvalUrl, shouldOpen: options.open });
	return opened ? { requestId } : { requestId, approvalUrl };
}

export async function createLogoutBridge({
	network,
	all,
	webOrigin,
	...bridgeOptions
}: {
	network?: SugarNetwork | undefined;
	all: boolean;
	webOrigin: string;
} & BridgeOptions): Promise<LogoutBridge> {
	const options = resolveBridgeOptions(bridgeOptions);
	const state = randomHex(WALLET_STATE_TOKEN_BYTES);
	const loopback = await createLoopbackServer(webOrigin);
	const { server, port, close } = loopback;
	const {
		promise: done,
		resolve,
		reject,
	} = Promise.withResolvers<{
		network?: SugarNetwork | undefined;
		all: boolean;
	}>();
	const timeout = setTimeout(() => {
		close();
		reject(new Error('Wallet logout expired. Start logout again.'));
	}, options.timeoutMs).unref();

	server.on(
		'request',
		asyncRequestListener(async (request, response) => {
			if (!loopback.authorize({ request, response })) {
				return;
			}
			const url = new URL(request.url ?? '/', loopbackOrigin(port));
			if (request.method === 'GET' && url.pathname === '/request') {
				if (!(await hasQueryState(url, state))) {
					respond({ response, status: 403, body: { error: 'Invalid logout state' } });
					return;
				}
				loopback.disposeLauncher();
				respond({ response, status: 200, body: { network, all } });
				return;
			}
			if (!isCallback(request, url) || !isJson(request)) {
				respond({ response, status: 404, body: { error: 'Not found' } });
				return;
			}
			try {
				const payload = await readCallback({ request, maxBodyBytes: options.maxBodyBytes, state });
				if (payload == null) {
					respond({ response, status: 403, body: { error: 'Invalid logout callback' } });
					return;
				}
				if (all) {
					await clearCredentials();
				} else if (network) {
					await removeProfile(network);
				}
				clearTimeout(timeout);
				respond({ response, status: 200, body: { ok: true } });
				resolve({ network, all });
				setTimeout(close, BRIDGE_CLOSE_DELAY_MS).unref();
			} catch {
				respond({ response, status: 400, body: { error: 'Invalid request' } });
			}
		}),
	);

	const url = new URL('/connection', webOrigin);
	url.searchParams.set('port', String(port));
	url.searchParams.set('state', state);
	url.searchParams.set('action', 'logout');
	if (all) {
		url.searchParams.set('all', 'true');
	}
	const bridgeUrl = url.toString();
	await loopback.open({ url: bridgeUrl, shouldOpen: options.open });
	return { url: bridgeUrl, done, close };
}
