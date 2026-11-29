// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type * as ChildProcess from 'node:child_process';
import { vi } from 'vitest';

vi.mock('open', () => ({
	default: vi.fn<() => Promise<void>>(() => Promise.resolve()),
}));

// A real CLI subprocess could launch a browser outside this test worker.
vi.mock('node:child_process', async (importOriginal) => ({
	...(await importOriginal<typeof ChildProcess>()),
	spawn: () => {
		throw new Error('MCP tests must mock the command they spawn');
	},
}));
