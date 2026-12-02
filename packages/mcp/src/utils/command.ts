// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { VERSION } from '../version.js';

/**
 * The parent environment without npm settings. A server started by `npx` from a project inherits
 * `npm_config_*` values such as that project's registry or prefix, which would undo the home cwd.
 */
function npxEnvironment(): NodeJS.ProcessEnv {
	return Object.fromEntries(
		Object.entries(process.env).filter(([name]) => !name.toLowerCase().startsWith('npm_')),
	);
}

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
		env: npxEnvironment(),
	});
	child.on('error', () => {});
	child.unref();
	return {
		command: ['npx', ...npxArgs].join(' '),
		pid: child.pid,
	};
}
