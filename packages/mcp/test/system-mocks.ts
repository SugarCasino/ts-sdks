// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vi } from 'vitest';

const LAUNCH_URL_PATTERN = /location\.replace\((".*")\)/u;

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
		on: (event: string, listener: () => void) => void;
		unref: () => void;
	}
>(() => {
	throw new Error('MCP tests must mock the command they spawn');
});

/** Reads the URL from the private launcher page passed to the mocked browser opener. */
export function launchedUrl(path: string | undefined = openBrowser.mock.lastCall?.[0]): string {
	if (path == null) {
		throw new Error('No browser launch was recorded.');
	}
	const target = LAUNCH_URL_PATTERN.exec(readFileSync(path, 'utf8'))?.[1];
	if (target == null) {
		throw new Error(`No launch URL in ${path}.`);
	}
	const url: unknown = JSON.parse(target);
	if (typeof url !== 'string') {
		throw new TypeError('The launch URL is not a string.');
	}
	return url;
}
