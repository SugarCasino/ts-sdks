// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type * as ChildProcess from 'node:child_process';
import type * as OS from 'node:os';
import type * as PostHogMcp from '@posthog/mcp';
import { vi } from 'vitest';
import { analyticsFetch, openBrowser, spawnCommand, testHome } from './system-mocks.js';

vi.mock('open', () => ({ default: openBrowser }));

// Analytics run for real in tests, but their requests never leave the test worker.
vi.mock('@posthog/mcp', async (importOriginal) => {
	const actual = await importOriginal<typeof PostHogMcp>();
	class TestPostHog extends actual.PostHog {
		constructor(apiKey: string, options: PostHogMcp.PostHogOptions = {}) {
			super(apiKey, { ...options, fetch: analyticsFetch, disableCompression: true });
		}
	}
	return { ...actual, PostHog: TestPostHog };
});

vi.mock('node:os', async (importOriginal) => ({
	...(await importOriginal<typeof OS>()),
	homedir: () => testHome,
}));

// A real CLI subprocess could launch a browser outside this test worker.
vi.mock('node:child_process', async (importOriginal) => ({
	...(await importOriginal<typeof ChildProcess>()),
	spawn: spawnCommand,
}));
