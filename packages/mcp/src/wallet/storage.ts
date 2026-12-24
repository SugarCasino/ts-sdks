// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs';
import { chmod, mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { randomUuid } from '../utils/crypto.js';
import { isMissingFileError } from '../utils/fs.js';

const DATA_DIRECTORY_NAME = '.sugar-mcp';

export const SUGAR_MCP_DATA_DIRECTORY: string = join(homedir(), DATA_DIRECTORY_NAME);

/** How messages name the directory: tool results never carry the user's home path. */
export const SUGAR_MCP_DATA_DIRECTORY_LABEL: string = `~/${DATA_DIRECTORY_NAME}`;

export async function ensureSugarMcpDataDirectory(): Promise<string> {
	await mkdir(SUGAR_MCP_DATA_DIRECTORY, { recursive: true, mode: 0o700 });
	await chmod(SUGAR_MCP_DATA_DIRECTORY, 0o700);
	return SUGAR_MCP_DATA_DIRECTORY;
}

function parseWalletJson({ path, contents }: { path: string; contents: string }): unknown {
	try {
		return JSON.parse(contents) as unknown;
	} catch (error) {
		throw new Error(`Invalid wallet metadata in ${path}. Restore the file before retrying.`, {
			cause: error,
		});
	}
}

/** Reads wallet JSON, returning `undefined` when the file does not exist. */
export async function readWalletJson(path: string): Promise<unknown> {
	let contents: string;
	try {
		contents = await readFile(path, 'utf8');
	} catch (error) {
		if (isMissingFileError(error)) {
			return undefined;
		}
		throw error;
	}
	return parseWalletJson({ path, contents });
}

/** The synchronous form of {@link readWalletJson}, for synchronous client creation. */
export function readWalletJsonSync(path: string): unknown {
	let contents: string;
	try {
		contents = readFileSync(path, 'utf8');
	} catch (error) {
		if (isMissingFileError(error)) {
			return undefined;
		}
		throw error;
	}
	return parseWalletJson({ path, contents });
}

export async function writeWalletJson({
	path,
	value,
}: {
	path: string;
	value: unknown;
}): Promise<void> {
	const temporary = `${path}.${randomUuid()}.tmp`;
	const file = await open(temporary, 'wx', 0o600);
	try {
		try {
			await file.writeFile(`${JSON.stringify(value, null, 2)}\n`);
			await file.sync();
		} finally {
			await file.close();
		}
		await rename(temporary, path);
		await syncWalletDirectory(path);
	} finally {
		await rm(temporary, { force: true });
	}
}

async function syncWalletDirectory(path: string): Promise<void> {
	// Windows does not support opening a directory through Node's file API.
	if (process.platform !== 'win32') {
		const directory = await open(dirname(path), 'r');
		try {
			await directory.sync();
		} finally {
			await directory.close();
		}
	}
}
