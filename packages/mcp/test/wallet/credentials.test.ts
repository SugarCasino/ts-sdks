// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { rm, stat, writeFile } from 'node:fs/promises';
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

	it('normalizes malformed persisted credential metadata', async () => {
		await credentials.saveCredentials({
			version: 1,
			defaultNetwork: 'testnet',
			profiles: {},
		});
		await writeFile(
			credentials.credentialsPath(),
			JSON.stringify({ defaultNetwork: 'devnet', profiles: 'invalid' }),
		);

		await expect(credentials.loadCredentials()).resolves.toEqual({
			version: 1,
			defaultNetwork: 'testnet',
			profiles: {},
		});
	});

	it('rejects profiles with an invalid Sui address', async () => {
		await credentials.saveCredentials({
			version: 1,
			defaultNetwork: 'testnet',
			profiles: {},
		});
		await writeFile(
			credentials.credentialsPath(),
			JSON.stringify({
				version: 1,
				defaultNetwork: 'testnet',
				profiles: {
					testnet: {
						address: 'not-an-address',
						walletType: 'wallet',
						frontendOrigin,
						connectedAt: '2026-01-01T00:00:00.000Z',
					},
				},
			}),
		);

		await expect(credentials.loadCredentials()).resolves.toEqual({
			version: 1,
			defaultNetwork: 'testnet',
			profiles: {},
		});
	});
});
