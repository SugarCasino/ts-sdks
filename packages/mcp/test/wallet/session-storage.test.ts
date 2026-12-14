// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUuid } from '../../src/utils/crypto.js';
import {
	listSessionWallets,
	persistSessionWallet,
	SESSION_WALLETS_FILE,
} from '../../src/wallet/session-storage.js';
import { testHome } from '../system-mocks.js';

const keychain = vi.hoisted(() => ({
	entries: new Map<string, string>(),
	interruption: 'none',
}));

vi.mock('@napi-rs/keyring', () => ({
	Entry: class Entry {
		constructor(
			private readonly service: string,
			private readonly account: string,
		) {}

		getPassword() {
			return keychain.entries.get(`${this.service}:${this.account}`) ?? null;
		}

		setPassword(secret: string) {
			if (keychain.interruption === 'before') {
				throw new Error('Interrupted keychain write');
			}
			keychain.entries.set(`${this.service}:${this.account}`, secret);
			if (keychain.interruption === 'after') {
				throw new Error('Interrupted keychain write');
			}
		}
	},
}));

vi.mock('@mysten/sui/cryptography', () => ({
	decodeSuiPrivateKey: (value: string) => ({ scheme: 'ED25519', secretKey: value }),
}));

vi.mock('@mysten/sui/keypairs/ed25519', () => ({
	Ed25519Keypair: {
		fromSecretKey: (value: string) => ({ toSuiAddress: () => value.replace('fake-key-', '') }),
	},
}));

vi.mock('../../src/utils/crypto.js', () => ({
	randomUuid: vi.fn<typeof randomUuid>(),
}));

const indexPath = SESSION_WALLETS_FILE;
const pendingPath = join(dirname(indexPath), 'session-wallet-pending.json');
const account = 'com.sugar.mcp:session-wallet:';
const fakeAddress = `0x${'a'.repeat(64)}`;

function saveWallet(name = 'Recovered', address = fakeAddress) {
	return persistSessionWallet({
		signer: { toSuiAddress: () => address, getSecretKey: () => `fake-key-${address}` },
		source: 'private-key',
		name,
	});
}

beforeEach(async () => {
	await rm(testHome, { force: true, recursive: true });
	keychain.entries.clear();
	keychain.interruption = 'none';
	vi.mocked(randomUuid).mockReset().mockReturnValue('pending-wallet');
});

afterEach(async () => {
	await rm(testHome, { force: true, recursive: true });
});

describe('session wallet index', () => {
	it('preserves the index and pending save when the index cannot be read', async () => {
		keychain.interruption = 'after';
		await expect(saveWallet()).rejects.toThrow('Unable to save');
		const pending = await readFile(pendingPath, 'utf8');
		await writeFile(indexPath, '{"wallets":[]}');

		await expect(listSessionWallets()).rejects.toThrow('Restore session-wallets.json');
		expect(await readFile(indexPath, 'utf8')).toBe('{"wallets":[]}');
		expect(await readFile(pendingPath, 'utf8')).toBe(pending);
		expect(keychain.entries.size).toBe(1);
	});

	it('recovers a completed keychain write once and preserves unrecognized index records', async () => {
		await listSessionWallets();
		const unrecognized = { name: 'Unrecognized', format: 0 };
		await writeFile(indexPath, JSON.stringify([unrecognized]));
		keychain.interruption = 'after';
		await expect(saveWallet()).rejects.toThrow('Unable to save');
		const pending = await readFile(pendingPath, 'utf8');
		expect(pending).not.toContain('fake-key-');
		expect((await stat(pendingPath)).mode & 0o777).toBe(0o600);

		const wallets = await listSessionWallets();
		expect(wallets).toEqual([expect.objectContaining({ name: 'Recovered', address: fakeAddress })]);
		expect(JSON.parse(await readFile(indexPath, 'utf8'))).toEqual([unrecognized, ...wallets]);
		expect((await stat(indexPath)).mode & 0o777).toBe(0o600);

		// Simulate an exit after the index rename and before journal cleanup.
		await writeFile(pendingPath, pending);
		expect(await listSessionWallets()).toEqual(wallets);
		await expect(stat(pendingPath)).rejects.toMatchObject({ code: 'ENOENT' });
	});

	it('discards pending metadata when no keychain write completed', async () => {
		keychain.interruption = 'before';
		keychain.entries.set(`${account}unrelated`, 'unrelated-key');
		await expect(saveWallet()).rejects.toThrow('Unable to save');

		await expect(listSessionWallets()).resolves.toEqual([]);
		await expect(stat(pendingPath)).rejects.toMatchObject({ code: 'ENOENT' });
		expect([...keychain.entries]).toEqual([[`${account}unrelated`, 'unrelated-key']]);
	});

	it('preserves an existing key on an ID collision', async () => {
		keychain.entries.set(`${account}pending-wallet`, 'unrelated-key');

		await expect(saveWallet()).rejects.toThrow('ID already exists');
		await expect(stat(pendingPath)).rejects.toMatchObject({ code: 'ENOENT' });
		expect(keychain.entries.get(`${account}pending-wallet`)).toBe('unrelated-key');
	});

	it('keeps the journal and unrelated key when pending metadata does not match', async () => {
		keychain.interruption = 'after';
		await expect(saveWallet()).rejects.toThrow('Unable to save');
		const pending = await readFile(pendingPath, 'utf8');
		const unrelated = `fake-key-0x${'b'.repeat(64)}`;
		keychain.entries.set(`${account}pending-wallet`, unrelated);

		await expect(listSessionWallets()).rejects.toThrow('does not match');
		await expect(stat(indexPath)).rejects.toMatchObject({ code: 'ENOENT' });
		expect(await readFile(pendingPath, 'utf8')).toBe(pending);
		expect(keychain.entries.get(`${account}pending-wallet`)).toBe(unrelated);
	});

	it('serializes concurrent saves and keeps both wallets', async () => {
		vi.mocked(randomUuid).mockReturnValueOnce('first').mockReturnValueOnce('second');
		const wallets = await Promise.all([saveWallet('First'), saveWallet('Second')]);

		expect(await listSessionWallets()).toEqual(expect.arrayContaining(wallets));
		expect(keychain.entries.size).toBe(2);
	});
});
