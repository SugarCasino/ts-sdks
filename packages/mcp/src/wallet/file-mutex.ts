// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { open } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const SQLITE_BUSY = 5;
const LOCK_TIMEOUT_MS = 5000;
const RETRY_INTERVAL_MS = 25;

/**
 * A cross-process mutex backed by a SQLite writer reservation. Keep the lock file at a stable path
 * so every writer opens the same file, including after a crash.
 */
export class FileMutex {
	readonly #path: string;

	constructor(path: string) {
		this.#path = path;
	}

	async runExclusive<T>(operation: () => Promise<T>): Promise<T> {
		const { DatabaseSync } = await import('node:sqlite');
		// SQLite would create the file with the process umask; make it owner-only like the other wallet files.
		const file = await open(this.#path, 'a', 0o600);
		try {
			await file.chmod(0o600);
		} finally {
			await file.close();
		}
		const db = new DatabaseSync(this.#path);
		try {
			const deadline = performance.now() + LOCK_TIMEOUT_MS;
			for (;;) {
				try {
					db.exec('BEGIN IMMEDIATE');
					break;
				} catch (error) {
					if (
						!(error instanceof Error && 'errcode' in error && error.errcode === SQLITE_BUSY) ||
						performance.now() >= deadline
					) {
						throw error;
					}
					// oxlint-disable-next-line no-await-in-loop -- Retry sequentially so the current writer can finish its asynchronous file operations.
					await delay(RETRY_INTERVAL_MS);
				}
			}
			return await operation();
		} finally {
			db.close();
		}
	}
}
