// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import {
	createServer,
	type Server as HttpServer,
	type IncomingMessage,
	type RequestListener,
	type ServerResponse,
} from 'node:http';
import type { Server } from 'node:net';
import type { Readable } from 'node:stream';

export const LOOPBACK_HOST: string = '127.0.0.1';
export const LOOPBACK_ORIGIN: string = `http://${LOOPBACK_HOST}`;
/** Wallet bridges and session setups this process keeps open at once. */
export const MAX_OPEN_LOOPBACK_SERVERS: number = 8;
let openLoopbackServers = 0;
/** Connections one loopback server accepts at once, so unverified request bodies stay bounded. */
export const MAX_LOOPBACK_CONNECTIONS: number = 16;
/** Time a client has to send its headers, and its whole request, before the server drops it. */
export const LOOPBACK_HEADERS_TIMEOUT_MS: number = 10_000;
export const LOOPBACK_REQUEST_TIMEOUT_MS: number = 15_000;

/** Counts a wallet loopback server until it closes, and rejects a new one past the limit. */
export function reserveLoopbackServer(server: Pick<Server, 'once'>): void {
	if (openLoopbackServers >= MAX_OPEN_LOOPBACK_SERVERS) {
		throw new Error(
			`Too many Sugar wallet browser requests are open (limit ${MAX_OPEN_LOOPBACK_SERVERS}). Finish or close an open approval, login, logout or session wallet setup, or wait for it to expire, then retry.`,
		);
	}
	openLoopbackServers += 1;
	server.once('close', () => {
		openLoopbackServers -= 1;
	});
}

/** Creates a counted wallet loopback server with bounded connections and request time. */
export function createLoopbackHttpServer(listener?: RequestListener): HttpServer {
	const server = createServer(
		{
			headersTimeout: LOOPBACK_HEADERS_TIMEOUT_MS,
			requestTimeout: LOOPBACK_REQUEST_TIMEOUT_MS,
			// Node checks these timeouts every 30 s by default; check every second instead.
			connectionsCheckingInterval: 1_000,
		},
		listener,
	);
	reserveLoopbackServer(server);
	server.maxConnections = MAX_LOOPBACK_CONNECTIONS;
	return server;
}

export function loopbackOrigin(port: number | string): string {
	return `${LOOPBACK_ORIGIN}:${port}`;
}

export function getLoopbackServerPort(server: Pick<Server, 'address'>): number {
	const address = server.address();
	if (address == null || typeof address === 'string') {
		throw new Error('Unable to resolve the local server address.');
	}
	return address.port;
}

/** Adapts asynchronous local HTTP handlers to Node's synchronous listener contract. */
export function asyncRequestListener(
	handler: (request: IncomingMessage, response: ServerResponse) => Promise<void>,
): RequestListener {
	return (request, response) => {
		void handler(request, response).catch((error: unknown) => {
			response.destroy(
				error instanceof Error ? error : new Error('Local request failed.', { cause: error }),
			);
		});
	};
}

export function escapeHtml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

/** Reads a UTF-8 request body, destroying the request once it exceeds `maxBytes`. */
export function readLimitedBody({
	request,
	maxBytes,
	tooLargeMessage,
}: {
	request: Readable;
	maxBytes: number;
	tooLargeMessage: string;
}): Promise<string> {
	return new Promise<string>((resolve, reject) => {
		const decoder = new TextDecoder();
		let body = '';
		let length = 0;
		request.on('data', (chunk: Uint8Array) => {
			length += chunk.length;
			if (length > maxBytes) {
				request.destroy();
				reject(new RangeError(tooLargeMessage));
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
