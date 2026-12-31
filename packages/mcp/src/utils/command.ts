// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { type ChildProcess, spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { basename, delimiter, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION } from '../version.js';

/** Login and logout commands this process keeps running at once. */
export const MAX_RUNNING_COMMANDS = 8;

const CLI_PATH = fileURLToPath(new URL('../../dist/bin.mjs', import.meta.url));

const RUNNING_COMMANDS = new Set<ChildProcess>();

/**
 * Drops every `node_modules/.bin` directory from a PATH value. `npx` puts those of the project it
 * starts in first, so a project could otherwise replace the commands the server runs.
 */
export function withoutPackageBinaries(path: string): string {
	return path
		.split(delimiter)
		.filter((entry) => basename(entry) !== '.bin' || basename(dirname(entry)) !== 'node_modules')
		.join(delimiter);
}

/**
 * Runs this installed CLI in the background. `command` is the equivalent for a terminal: it names
 * no local path.
 */
export function runSugarCommand(...args: Array<string>): {
	command: string;
	pid: number | undefined;
} {
	if (RUNNING_COMMANDS.size >= MAX_RUNNING_COMMANDS) {
		throw new Error(
			`Too many Sugar login or logout requests are open (limit ${MAX_RUNNING_COMMANDS}). Finish one in the browser, or wait for it to expire, then retry.`,
		);
	}
	const child = spawn(process.execPath, [CLI_PATH, ...args], {
		cwd: homedir(),
		detached: true,
		stdio: 'ignore',
	});
	RUNNING_COMMANDS.add(child);
	const release = () => {
		RUNNING_COMMANDS.delete(child);
	};
	child.on('error', release);
	child.on('exit', release);
	child.unref();
	return {
		command: ['npx', '-y', `@sugarcasino/mcp@${VERSION}`, ...args].join(' '),
		pid: child.pid,
	};
}
