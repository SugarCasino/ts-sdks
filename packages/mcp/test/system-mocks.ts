// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vi } from 'vitest';

export const testHome = join(tmpdir(), `sugar-mcp-test-${randomUUID()}`);
export const openBrowser = vi.fn<(url: string) => Promise<void>>(() => Promise.resolve());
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
