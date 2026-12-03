// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import {
	asyncRequestListener,
	createLoopbackHttpServer,
	getLoopbackServerPort,
	LOOPBACK_HEADERS_TIMEOUT_MS,
	LOOPBACK_HOST,
	LOOPBACK_ORIGIN,
	LOOPBACK_REQUEST_TIMEOUT_MS,
	loopbackOrigin,
	MAX_LOOPBACK_CONNECTIONS,
	MAX_OPEN_LOOPBACK_SERVERS,
	readLimitedBody,
	reserveLoopbackServer,
} from '../../src/wallet/loopback.js';

describe('wallet loopback helpers', () => {
	it.each([
		{ rejection: new Error('request failed'), expected: { message: 'request failed' } },
		{
			rejection: 'request failed',
			expected: { message: 'Local request failed.', cause: 'request failed' },
		},
	])(
		'closes requests when an asynchronous handler rejects: $rejection',
		async ({ rejection, expected }) => {
			const request = new IncomingMessage(new Socket());
			const response = new ServerResponse(request);
			const destroy = vi.spyOn(response, 'destroy').mockReturnValue(response);
			try {
				const handler = vi.fn<() => Promise<void>>().mockRejectedValue(rejection);
				asyncRequestListener(handler)(request, response);
				await Promise.resolve();
				expect(destroy).toHaveBeenCalledOnce();
				expect(destroy.mock.calls[0]![0]).toMatchObject(expected);
			} finally {
				request.destroy();
			}
		},
	);

	it('centralizes loopback host values', () => {
		expect(LOOPBACK_HOST).toBe('127.0.0.1');
		expect(LOOPBACK_ORIGIN).toBe('http://127.0.0.1');
	});

	it('reads the assigned TCP port and rejects missing or non-TCP addresses', () => {
		expect(
			getLoopbackServerPort({
				address: () => ({ address: '127.0.0.1', family: 'IPv4', port: 12345 }),
			}),
		).toBe(12345);
		expect(() => getLoopbackServerPort({ address: () => null })).toThrow(
			'Unable to resolve the local server address.',
		);
		expect(() => getLoopbackServerPort({ address: () => '/tmp/socket' })).toThrow(
			'Unable to resolve the local server address.',
		);
	});

	it('formats loopback origins for numeric and string ports', () => {
		expect(loopbackOrigin(12345)).toBe('http://127.0.0.1:12345');
		expect(loopbackOrigin('54321')).toBe('http://127.0.0.1:54321');
	});
});

describe('reserveLoopbackServer', () => {
	it('rejects servers past the open limit until one closes', () => {
		const servers = Array.from({ length: MAX_OPEN_LOOPBACK_SERVERS }, () => createServer());
		for (const server of servers) {
			reserveLoopbackServer(server);
		}
		const next = createServer();
		try {
			expect(() => {
				reserveLoopbackServer(next);
			}).toThrow(
				`Too many Sugar wallet browser requests are open (limit ${MAX_OPEN_LOOPBACK_SERVERS}).`,
			);
			servers[0]!.emit('close');
			expect(() => {
				reserveLoopbackServer(next);
			}).not.toThrow();
		} finally {
			for (const server of [...servers.slice(1), next]) {
				server.emit('close');
			}
		}
	});
});

describe('createLoopbackHttpServer', () => {
	it('bounds connections and request time on every wallet loopback server', () => {
		const server = createLoopbackHttpServer();
		try {
			expect(server.maxConnections).toBe(MAX_LOOPBACK_CONNECTIONS);
			expect(server.headersTimeout).toBe(LOOPBACK_HEADERS_TIMEOUT_MS);
			expect(server.requestTimeout).toBe(LOOPBACK_REQUEST_TIMEOUT_MS);
		} finally {
			server.emit('close');
		}
	});

	it('drops connections past the limit while the earlier ones stay open', async () => {
		const server = createLoopbackHttpServer();
		await new Promise<void>((resolve) => {
			server.listen(0, LOOPBACK_HOST, resolve);
		});
		const port = getLoopbackServerPort(server);
		const connect = () =>
			new Promise<Socket>((resolve) => {
				const socket = new Socket();
				socket.connect(port, LOOPBACK_HOST, () => {
					resolve(socket);
				});
			});
		const sockets: Array<Socket> = [];
		try {
			sockets.push(
				...(await Promise.all(Array.from({ length: MAX_LOOPBACK_CONNECTIONS }, connect))),
			);
			const extra = await connect();
			sockets.push(extra);
			await new Promise<void>((resolve) => {
				extra.once('close', () => {
					resolve();
				});
			});
			expect(sockets.slice(0, -1).every((socket) => !socket.destroyed)).toBe(true);
		} finally {
			for (const socket of sockets) {
				socket.destroy();
			}
			await new Promise<void>((resolve) => {
				server.close(() => {
					resolve();
				});
			});
		}
	});
});

describe('readLimitedBody', () => {
	const euro = new TextEncoder().encode('€');

	it('decodes a multi-byte character split across chunks', async () => {
		const request = Readable.from([euro.subarray(0, 1), euro.subarray(1)]);
		await expect(
			readLimitedBody({ request, maxBytes: euro.length, tooLargeMessage: 'too large' }),
		).resolves.toBe('€');
	});

	it('rejects and destroys a body over the byte limit', async () => {
		const request = Readable.from([euro]);
		await expect(
			readLimitedBody({ request, maxBytes: euro.length - 1, tooLargeMessage: 'too large' }),
		).rejects.toThrow(new RangeError('too large'));
		expect(request.destroyed).toBe(true);
	});
});
