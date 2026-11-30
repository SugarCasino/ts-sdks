// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vi } from 'vitest';

export const testHome = join(tmpdir(), `sugar-mcp-test-${randomUUID()}`);
export const openBrowser = vi.fn<(url: string) => Promise<void>>(() => Promise.resolve());
export const analyticsFetch = vi.fn<
	(
		url: string,
		options: { body?: unknown },
	) => Promise<{ status: number; text: () => Promise<string>; json: () => Promise<unknown> }>
>(() =>
	// PostHog's capture endpoint answers with per-event results; none means every event arrived.
	Promise.resolve({
		status: 200,
		text: () => Promise.resolve('{"results":{}}'),
		json: () => Promise.resolve({ results: {} }),
	}),
);
export const spawnCommand = vi.fn<
	(
		command: string,
		args: Array<string>,
		options: object,
	) => {
		pid: number;
		on: () => void;
		unref: () => void;
	}
>(() => {
	throw new Error('MCP tests must mock the command they spawn');
});
