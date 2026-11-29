// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type * as ChildProcess from 'node:child_process';
import type * as OS from 'node:os';
import { vi } from 'vitest';
import { openBrowser, spawnCommand, testHome } from './system-mocks.js';

vi.mock('open', () => ({ default: openBrowser }));
vi.mock('node:os', async (importOriginal) => ({
	...(await importOriginal<typeof OS>()),
	homedir: () => testHome,
}));

// A real CLI subprocess could launch a browser outside this test worker.
vi.mock('node:child_process', async (importOriginal) => ({
	...(await importOriginal<typeof ChildProcess>()),
	spawn: spawnCommand,
}));
