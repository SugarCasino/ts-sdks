// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { VERSION } from '../version.js';

export function runSugarCommand(...args: Array<string>): {
	command: string;
	pid: number | undefined;
} {
	const npxArgs = ['-y', `@sugarcasino/mcp@${VERSION}`, ...args];
	const child = spawn('npx', npxArgs, {
		// Run outside the host-chosen cwd so npm cannot pick up a planted local .npmrc or node_modules.
		cwd: homedir(),
		detached: true,
		stdio: 'ignore',
		env: process.env,
	});
	child.on('error', () => {});
	child.unref();
	return {
		command: ['npx', ...npxArgs].join(' '),
		pid: child.pid,
	};
}
