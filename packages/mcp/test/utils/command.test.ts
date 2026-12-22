// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { delimiter, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import packageJson from '../../package.json' with { type: 'json' };
import {
	MAX_RUNNING_COMMANDS,
	runSugarCommand,
	withoutPackageBinaries,
} from '../../src/utils/command.js';
import { spawnCommand, testHome } from '../system-mocks.js';

/** Mocks the next spawned command and returns a function that ends it. */
function mockCommand(event: 'error' | 'exit' = 'exit') {
	const listeners = new Map<string, () => void>();
	const unref = vi.fn<() => void>();
	spawnCommand.mockReturnValueOnce({
		pid: 1234,
		on: (name, listener) => {
			listeners.set(name, listener);
		},
		unref,
	});
	return { unref, end: () => listeners.get(event)?.() };
}

describe('runSugarCommand', () => {
	it('runs the installed CLI with the current Node.js, not a command found in PATH', () => {
		const { unref, end } = mockCommand();

		const result = runSugarCommand('login', '--network', 'testnet');
		end();

		expect(spawnCommand).toHaveBeenLastCalledWith(
			process.execPath,
			[expect.stringMatching(/[\\/]dist[\\/]bin\.mjs$/u), 'login', '--network', 'testnet'],
			{ cwd: testHome, detached: true, stdio: 'ignore' },
		);
		expect(unref).toHaveBeenCalledOnce();
		expect(result).toEqual({
			command: `npx -y @sugarcasino/mcp@${packageJson.version} login --network testnet`,
			pid: 1234,
		});
	});

	it.each(['exit', 'error'] as const)(
		'refuses a command past the limit until one ends with %s',
		(event) => {
			const commands = Array.from({ length: MAX_RUNNING_COMMANDS }, () => {
				const command = mockCommand(event);
				runSugarCommand('login');
				return command;
			});

			expect(() => runSugarCommand('login')).toThrow(/Too many Sugar login or logout requests/u);
			commands[0]!.end();
			commands.push(mockCommand(event));
			expect(() => runSugarCommand('login')).not.toThrow();

			for (const { end } of commands) {
				end();
			}
		},
	);
});

describe('withoutPackageBinaries', () => {
	it('drops only the node_modules/.bin directories', () => {
		const kept = [join('/usr', 'bin'), join('/home', 'user', '.bin'), join('/opt', 'node_modules')];
		const project = join('/project', 'node_modules', '.bin');

		expect(withoutPackageBinaries([project, ...kept, project].join(delimiter))).toBe(
			kept.join(delimiter),
		);
	});
});
