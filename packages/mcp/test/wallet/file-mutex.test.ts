// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { describe, expect, it, vi } from 'vitest';
import { FileMutex } from '../../src/wallet/file-mutex.js';

describe('Cross-process file mutex', () => {
	it('waits for another process and acquires its lock after that process exits', async () => {
		const directory = await mkdtemp(join(tmpdir(), 'mcp-mutex-'));
		const path = join(directory, 'lock.sqlite');
		const child = execFile(process.execPath, [
			'--input-type=module',
			'-e',
			`
 import { DatabaseSync } from 'node:sqlite';
 const db = new DatabaseSync(process.argv[1]);
 db.exec('BEGIN IMMEDIATE');
 process.stdout.write('locked\\n');
 process.stdin.resume();
 `,
			path,
		]);
		const exited = once(child, 'exit');
		try {
			assert.ok(child.stdout);
			await Promise.race([
				once(child.stdout, 'data'),
				exited.then(() => {
					throw new Error('Lock holder exited before acquiring the lock.');
				}),
			]);
			const operation = vi.fn<() => Promise<string>>().mockResolvedValue('acquired');
			const waiting = new FileMutex(path).runExclusive(operation);
			try {
				await delay(75);
				expect(operation).not.toHaveBeenCalled();
			} finally {
				child.kill();
				await exited;
				await expect(waiting).resolves.toBe('acquired');
			}
			expect(operation).toHaveBeenCalledOnce();
		} finally {
			child.kill();
			await exited;
			await rm(directory, { recursive: true, force: true });
		}
	});
});
