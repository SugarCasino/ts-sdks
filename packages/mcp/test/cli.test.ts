// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runSugarCli } from '../src/cli.js';
import * as server from '../src/server/index.js';
import { clearCredentials, setDefaultNetwork } from '../src/wallet/credentials.js';
import * as wallet from '../src/wallet/index.js';

const address = `0x${'a'.repeat(64)}`;

describe('sugar cli telemetry options', () => {
	it.each([
		{ argv: [], telemetry: true },
		{ argv: ['--no-telemetry'], telemetry: false },
	])('passes the startup preference for $argv', async ({ argv, telemetry }) => {
		const start = vi.spyOn(server, 'startSugarMcpServer').mockResolvedValue();
		try {
			await runSugarCli(argv);
			expect(start).toHaveBeenCalledWith({ telemetry });
		} finally {
			start.mockRestore();
		}
	});
});

async function loginWithoutNetwork() {
	const login = vi.spyOn(wallet, 'createLoginBridge').mockResolvedValue({
		url: 'https://mcp.sugar.win/connection',
		close: vi.fn<() => void>(),
		done: Promise.resolve({
			frontendOrigin: 'https://mcp.sugar.win',
			connectedAt: '2026-01-01T00:00:00Z',
			address,
			walletType: 'wallet',
		}),
	});
	const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
	const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
	try {
		await runSugarCli(['login', '--no-open', '--json']);
		return login.mock.calls[0]?.[0].network;
	} finally {
		stdout.mockRestore();
		stderr.mockRestore();
		login.mockRestore();
	}
}

describe('sugar cli login network', () => {
	beforeEach(async () => {
		await clearCredentials();
	});

	it('keeps the saved default network when --network is omitted', async () => {
		await setDefaultNetwork('mainnet');
		await expect(loginWithoutNetwork()).resolves.toBe('mainnet');
	});

	it('uses testnet when --network is omitted and nothing is saved', async () => {
		await expect(loginWithoutNetwork()).resolves.toBe('testnet');
	});
});

describe('sugar cli bridge options', () => {
	beforeEach(() => {
		vi.unstubAllEnvs();
		vi.spyOn(wallet, 'clearCredentials').mockImplementation(() => Promise.resolve());
	});

	it('passes bridge timeout, body size, and open flags to login bridges', async () => {
		vi.spyOn(wallet, 'createLoginBridge').mockResolvedValue({
			url: 'https://mcp.testnet.sugar.win/connection',
			close: vi.fn<() => void>(),
			done: Promise.resolve({
				frontendOrigin: 'http://localhost:5173',
				connectedAt: '2026-01-01T00:00:00Z',
				address,
				walletType: 'wallet',
			}),
		});
		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
		const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

		try {
			await runSugarCli([
				'login',
				'--network',
				'mainnet',
				'--timeout-ms',
				'1000',
				'--max-body-bytes',
				'2048',
				'--web-url',
				'http://localhost:5173',
				'--no-open',
				'--json',
			]);
		} finally {
			stdout.mockRestore();
			stderr.mockRestore();
		}

		expect(wallet.createLoginBridge).toHaveBeenCalledWith({
			network: 'mainnet',
			webOrigin: 'http://localhost:5173',
			timeoutMs: 1000,
			maxBodyBytes: 2048,
			open: false,
		});
	});

	it('opens both network logout pages for logout --all', async () => {
		vi.spyOn(wallet, 'loadCredentials').mockResolvedValue({
			version: 1,
			defaultNetwork: 'testnet',
			profiles: {},
		});
		vi.spyOn(wallet, 'createLogoutBridge').mockImplementation((input) =>
			Promise.resolve({
				url: `${input.webOrigin}/connection`,
				done: Promise.resolve({ network: input.network, all: input.all }),
				close: vi.fn<() => void>(),
			}),
		);
		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
		const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

		await runSugarCli(['logout', '--all', '--json']);

		expect(wallet.createLogoutBridge).toHaveBeenCalledTimes(2);
		expect(wallet.createLogoutBridge).toHaveBeenNthCalledWith(1, {
			network: 'mainnet',
			all: true,
			webOrigin: 'https://mcp.sugar.win',
			timeoutMs: undefined,
			maxBodyBytes: undefined,
			open: true,
		});
		expect(wallet.createLogoutBridge).toHaveBeenNthCalledWith(2, {
			network: 'testnet',
			all: true,
			webOrigin: 'https://mcp.testnet.sugar.win',
			timeoutMs: undefined,
			maxBodyBytes: undefined,
			open: true,
		});
		expect(stderr).toHaveBeenCalledWith(
			'Open these URLs to disconnect your wallet:\nhttps://mcp.sugar.win/connection\nhttps://mcp.testnet.sugar.win/connection\n',
		);
		stdout.mockRestore();
		stderr.mockRestore();
	});

	it('uses one logout page for logout --all with a custom web URL', async () => {
		vi.spyOn(wallet, 'loadCredentials').mockResolvedValue({
			version: 1,
			defaultNetwork: 'testnet',
			profiles: {},
		});
		vi.spyOn(wallet, 'createLogoutBridge').mockResolvedValue({
			url: 'http://localhost:5173/connection',
			done: Promise.resolve({ all: true }),
			close: vi.fn<() => void>(),
		});
		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
		const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

		await runSugarCli(['logout', '--all', '--web-url', 'http://localhost:5173', '--json']);

		expect(wallet.createLogoutBridge).toHaveBeenCalledTimes(1);
		expect(wallet.createLogoutBridge).toHaveBeenCalledWith({
			network: undefined,
			all: true,
			webOrigin: 'http://localhost:5173',
			timeoutMs: undefined,
			maxBodyBytes: undefined,
			open: true,
		});
		stdout.mockRestore();
		stderr.mockRestore();
	});
});

describe('sugar cli clean', () => {
	it('reports that play session keys were kept', async () => {
		const clear = vi.spyOn(wallet, 'clearCredentials').mockResolvedValue();
		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
		try {
			await runSugarCli(['clean']);
			expect(clear).toHaveBeenCalledOnce();
			const output = String(stdout.mock.calls[0]?.[0]);
			expect(output).toContain(
				`Removed the paired wallet credentials (${wallet.credentialsPath()}).`,
			);
			expect(output).toContain('Play session keys were kept');
			expect(output).toContain('operating-system keychain');
			expect(output).not.toContain('Removed all');
		} finally {
			stdout.mockRestore();
			clear.mockRestore();
		}
	});
});
