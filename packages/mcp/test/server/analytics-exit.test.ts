// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { PassThrough } from 'node:stream';
import { PostHog } from '@posthog/mcp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSugarMcpAnalyticsOnExit } from '../../src/server/analytics.js';
import { createSugarMcpServer } from '../../src/server/mcp-server.js';

const signals = ['SIGINT', 'SIGTERM'] as const;
const signalListeners = new Map(signals.map((signal) => [signal, process.listeners(signal)]));

describe('Sugar MCP analytics on exit', () => {
	afterEach(() => {
		for (const signal of signals) {
			for (const listener of process.listeners(signal)) {
				if (signalListeners.get(signal)?.includes(listener) !== true) {
					process.off(signal, listener);
				}
			}
		}
	});

	it('flushes when stdin ends, then lets a stop signal end the process', async () => {
		createSugarMcpServer();
		const shutdown = vi.spyOn(PostHog.prototype, 'shutdown');
		const kill = vi.spyOn(process, 'kill').mockReturnValue(true);
		const stdin = new PassThrough();
		flushSugarMcpAnalyticsOnExit(stdin);

		stdin.end();
		stdin.resume();
		await vi.waitFor(() => {
			expect(shutdown).toHaveBeenCalledWith(2000);
		});

		process.emit('SIGTERM', 'SIGTERM');
		await vi.waitFor(() => {
			expect(kill).toHaveBeenCalledWith(process.pid, 'SIGTERM');
		});
		expect(shutdown).toHaveBeenCalledOnce();
	});
});
