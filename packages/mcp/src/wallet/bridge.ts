// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { sameState } from '../utils/crypto.js';
import { isNonArrayRecord } from '../utils/record.js';
import { MAX_TIMEOUT_MS, resolvePositiveInteger } from '../utils/validation.js';
import { type BrowserLaunch, openPrivateUrl } from './launch.js';
import {
	createLoopbackHttpServer,
	getLoopbackServerPort,
	LOOPBACK_HOST,
	readLimitedBody,
} from './loopback.js';

export type BridgeOptions = {
	timeoutMs?: number | undefined;
	maxBodyBytes?: number | undefined;
	open?: boolean | undefined;
};

export const DEFAULT_TIMEOUT_MS: number = 5 * 60_000;
export const DEFAULT_MAX_BODY_BYTES: number = 16 * 1024;
export const MAX_BODY_BYTES: number = 1024 * 1024;
export const BRIDGE_TIMEOUT_MS_ENV: string = 'SUGAR_MCP_BRIDGE_TIMEOUT_MS';
export const BRIDGE_MAX_BODY_BYTES_ENV: string = 'SUGAR_MCP_BRIDGE_MAX_BODY_BYTES';
const BRIDGE_CLOSE_DELAY_MS = 100;

export function resolveBridgeOptions(options: BridgeOptions = {}): {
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

export function isCallback({ request, url }: { request: IncomingMessage; url: URL }): boolean {
	return request.method === 'POST' && url.pathname === '/callback';
}

export function isJson(request: IncomingMessage): boolean {
	return request.headers['content-type']?.startsWith('application/json') === true;
}

export function hasQueryState({ url, state }: { url: URL; state: string }): boolean {
	return sameState({ left: url.searchParams.get('state') ?? '', right: state });
}

/** Reads a JSON object callback, or returns null when its `state` does not match the bridge. */
export async function readCallback({
	request,
	maxBodyBytes,
	state,
}: {
	request: IncomingMessage;
	maxBodyBytes: number;
	state: string;
}): Promise<Record<string, unknown> | null> {
	const payload: unknown = JSON.parse(
		await readLimitedBody({
			request,
			maxBytes: maxBodyBytes,
			tooLargeMessage: 'Request body is too large.',
		}),
	);
	if (!isNonArrayRecord(payload)) {
		throw new TypeError('Expected a JSON object.');
	}
	return typeof payload['state'] === 'string' && sameState({ left: payload['state'], right: state })
		? payload
		: null;
}

export function respond({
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

export async function createLoopbackServer(webOrigin: string): Promise<{
	server: Server;
	port: number;
	close: () => void;
	/** Leaves the last response time to reach the page. */
	closeAfterResponse: () => void;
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
	const close = () => {
		server.close();
	};
	return {
		server,
		port,
		close,
		closeAfterResponse: () => {
			setTimeout(close, BRIDGE_CLOSE_DELAY_MS).unref();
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

/** The outcome of a login or logout, rejected with `expiredMessage` once its bridge times out. */
export function createBridgeResult<TResult>({
	close,
	timeoutMs,
	expiredMessage,
}: {
	close: () => void;
	timeoutMs: number;
	expiredMessage: string;
}): {
	done: Promise<TResult>;
	resolve: (result: TResult) => void;
	timeout: NodeJS.Timeout;
} {
	const { promise: done, resolve, reject } = Promise.withResolvers<TResult>();
	const timeout = setTimeout(() => {
		close();
		reject(new Error(expiredMessage));
	}, timeoutMs).unref();
	return { done, resolve, timeout };
}

/** The approval site page that calls back the bridge on `port`. */
export function bridgePageUrl({
	webOrigin,
	path,
	port,
	state,
}: {
	webOrigin: string;
	path: '/approval' | '/connection';
	port: number;
	state: string;
}): URL {
	const url = new URL(path, webOrigin);
	url.searchParams.set('port', String(port));
	url.searchParams.set('state', state);
	return url;
}
