// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as credentials from '../../src/wallet/credentials.js';
import { testHome } from '../system-mocks.js';

const frontendOrigin = 'http://localhost:5173';
const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const address = testAddress('a');
const zkLoginAddress = testAddress('b');

beforeEach(async () => {
	await rm(testHome, { force: true, recursive: true });
});

afterEach(async () => {
	await rm(testHome, { force: true, recursive: true });
});

describe('wallet credentials', () => {
	it('uses safe defaults when no credentials have been saved', async () => {
		await expect(credentials.loadCredentials()).resolves.toEqual({
			version: 1,
			defaultNetwork: 'testnet',
			profiles: {},
		});
		expect(credentials.readPersistedDefaultNetwork()).toBe('testnet');
	});

	it('reads a valid persisted default network synchronously', async () => {
		await credentials.saveCredentials({
			version: 1,
			defaultNetwork: 'mainnet',
			profiles: {},
		});

		expect(credentials.readPersistedDefaultNetwork()).toBe('mainnet');
	});

	it('merges concurrent network profile updates', async () => {
		const profile = {
			address,
			walletType: 'wallet',
			frontendOrigin,
			connectedAt: '2026-01-01',
		} as const;
		await Promise.all([
			credentials.saveProfile({ profile, network: 'mainnet' }),
			credentials.saveProfile({ profile, network: 'testnet' }),
		]);
		expect((await credentials.loadCredentials()).profiles).toEqual({
			mainnet: profile,
			testnet: profile,
		});
	});
	it('persists network-specific profiles with restrictive permissions', async () => {
		await credentials.saveProfile({
			network: 'mainnet',
			profile: {
				address,
				walletType: 'wallet',
				frontendOrigin,
				connectedAt: '2026-01-01T00:00:00.000Z',
			},
		});
		await credentials.saveProfile({
			network: 'testnet',
			profile: {
				address: zkLoginAddress,
				walletType: 'zklogin',
				frontendOrigin,
				connectedAt: '2026-01-02T00:00:00.000Z',
			},
		});

		const saved = await credentials.loadCredentials();
		expect(saved.defaultNetwork).toBe('testnet');
		expect(saved.profiles.mainnet?.walletType).toBe('wallet');
		expect(saved.profiles.testnet?.walletType).toBe('zklogin');
		expect((await stat(join(testHome, '.sugar-mcp'))).mode & 0o777).toBe(0o700);
		expect((await stat(credentials.credentialsPath())).mode & 0o777).toBe(0o600);

		await credentials.removeProfile('testnet');
		expect((await credentials.loadCredentials()).profiles).toEqual({
			mainnet: expect.objectContaining({ address }) as unknown,
		});
	});

	it('validates and stores canonical profile addresses', async () => {
		const profile = {
			address: `  0X${'A'.repeat(64)}  `,
			walletType: 'wallet',
			frontendOrigin,
			connectedAt: '2026-01-01T00:00:00.000Z',
		} as const;
		await credentials.saveProfile({ network: 'testnet', profile });
		const stored = await readFile(credentials.credentialsPath(), 'utf8');
		expect(JSON.parse(stored)).toMatchObject({ profiles: { testnet: { address } } });

		await expect(
			credentials.saveProfile({ network: 'testnet', profile: { ...profile, address: '0x' } }),
		).rejects.toThrow('Invalid connected wallet profile');
		expect(await readFile(credentials.credentialsPath(), 'utf8')).toBe(stored);
	});

	it('preserves unreadable metadata when updating the default network', async () => {
		await credentials.setDefaultNetwork('testnet');
		const invalid = '{"defaultNetwork":"mainnet","profiles":';
		await writeFile(credentials.credentialsPath(), invalid);

		await expect(credentials.loadCredentials()).rejects.toThrow('Restore the file');
		expect(() => credentials.readPersistedDefaultNetwork()).toThrow('Restore the file');
		await expect(credentials.setDefaultNetwork('mainnet')).rejects.toThrow('Restore the file');
		expect(await readFile(credentials.credentialsPath(), 'utf8')).toBe(invalid);
	});

	it('propagates credential file read errors', async () => {
		await mkdir(credentials.credentialsPath(), { recursive: true });

		await expect(credentials.loadCredentials()).rejects.toMatchObject({ code: 'EISDIR' });
		expect(() => credentials.readPersistedDefaultNetwork()).toThrow(
			expect.objectContaining({ code: 'EISDIR' }),
		);
		await expect(credentials.setDefaultNetwork('mainnet')).rejects.toMatchObject({
			code: 'EISDIR',
		});
	});

	it.each([
		{ version: 2, defaultNetwork: 'mainnet', profiles: {} },
		{ defaultNetwork: 'mainnet', profiles: 'legacy' },
	])('ignores an unrecognized credentials envelope %j, including its network', async (envelope) => {
		await credentials.setDefaultNetwork('testnet');
		const stored = JSON.stringify(envelope);
		await writeFile(credentials.credentialsPath(), stored);
		const defaults = { version: 1, defaultNetwork: 'testnet', profiles: {} } as const;

		await expect(credentials.loadCredentials()).resolves.toEqual(defaults);
		expect(credentials.readPersistedDefaultNetwork()).toBe('testnet');
		await expect(credentials.removeProfile('testnet')).rejects.toThrow('Restore credentials.json');
		await expect(credentials.saveCredentials(defaults)).rejects.toThrow('Restore credentials.json');
		expect(await readFile(credentials.credentialsPath(), 'utf8')).toBe(stored);
	});

	it('retains a healthy profile and preserves other stored metadata during updates', async () => {
		const healthy = {
			address,
			walletType: 'wallet',
			frontendOrigin,
			connectedAt: '2026-01-01T00:00:00.000Z',
		};
		const stored = {
			version: 1,
			defaultNetwork: 'devnet',
			profiles: { mainnet: healthy, testnet: { ...healthy, address: 'invalid' } },
		};
		await credentials.setDefaultNetwork('testnet');
		await writeFile(credentials.credentialsPath(), JSON.stringify(stored));

		await expect(credentials.loadCredentials()).resolves.toEqual({
			version: 1,
			defaultNetwork: 'testnet',
			profiles: { mainnet: healthy },
		});
		await credentials.setDefaultNetwork('mainnet');
		expect(JSON.parse(await readFile(credentials.credentialsPath(), 'utf8'))).toEqual({
			...stored,
			defaultNetwork: 'mainnet',
		});
	});
});
