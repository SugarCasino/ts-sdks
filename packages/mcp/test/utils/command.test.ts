// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import packageJson from '../../package.json' with { type: 'json' };
import { runSugarCommand } from '../../src/utils/command.js';
import { spawnCommand, testHome } from '../system-mocks.js';

describe('runSugarCommand', () => {
	it('starts the current MCP package version with npx', () => {
		const on = vi.fn<() => void>();
		const unref = vi.fn<() => void>();
		spawnCommand.mockReturnValueOnce({
			pid: 1234,
			on,
			unref,
		});

		const result = runSugarCommand('login', '--network', 'testnet');
		const packageSpec = `@sugarcasino/mcp@${packageJson.version}`;

		expect(spawnCommand).toHaveBeenCalledWith(
			'npx',
			['-y', packageSpec, 'login', '--network', 'testnet'],
			expect.objectContaining({
				detached: true,
				stdio: 'ignore',
			}),
		);
		expect(on).toHaveBeenCalledWith('error', expect.any(Function));
		expect(unref).toHaveBeenCalled();
		expect(result).toEqual({
			command: `npx -y ${packageSpec} login --network testnet`,
			pid: 1234,
		});
	});

	it('drops npm settings inherited from a parent npx', () => {
		spawnCommand.mockReturnValueOnce({
			pid: 1,
			on: vi.fn<() => void>(),
			unref: vi.fn<() => void>(),
		});
		vi.stubEnv('npm_config_registry', 'http://127.0.0.1:9/');
		vi.stubEnv('NPM_CONFIG_USERCONFIG', '/tmp/project/.npmrc');
		vi.stubEnv('SUGAR_MCP_TELEMETRY', '0');
		try {
			runSugarCommand('login');
		} finally {
			vi.unstubAllEnvs();
		}

		const options = spawnCommand.mock.lastCall?.[2];
		expect(options).not.toHaveProperty(['env', 'npm_config_registry']);
		expect(options).not.toHaveProperty(['env', 'NPM_CONFIG_USERCONFIG']);
		expect(options).toHaveProperty(['env', 'SUGAR_MCP_TELEMETRY'], '0');
	});

	it('runs npx from the home directory instead of the inherited working directory', () => {
		spawnCommand.mockReturnValueOnce({
			pid: 1,
			on: vi.fn<() => void>(),
			unref: vi.fn<() => void>(),
		});

		runSugarCommand('logout');

		expect(spawnCommand).toHaveBeenCalledWith(
			'npx',
			expect.any(Array),
			expect.objectContaining({ cwd: testHome }),
		);
	});
});
