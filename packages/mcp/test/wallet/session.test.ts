// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';
import * as crypto from '../../src/utils/crypto.js';
import * as session from '../../src/wallet/session.js';
import { launchedUrl, openBrowser, testHome } from '../system-mocks.js';

const keychainEntries = vi.hoisted(() => new Map<string, string>());
const keychainUnavailable = vi.hoisted(() => ({ value: false }));

vi.mock('@napi-rs/keyring', () => ({
	Entry: class Entry {
		constructor(
			private readonly service: string,
			private readonly account: string,
		) {
			if (keychainUnavailable.value) {
				throw new Error('Native keyring unavailable');
			}
		}

		getPassword() {
			return keychainEntries.get(`${this.service}:${this.account}`) ?? null;
		}

		setPassword(password: string) {
			keychainEntries.set(`${this.service}:${this.account}`, password);
		}
	},
}));

async function startSetup() {
	await session.createSessionWalletSetup();
	const launch = new URL(launchedUrl());
	return { setupUrl: launch.origin + '/', token: launch.hash.slice(1) };
}

function beginSetup(
	{ setupUrl, token }: Awaited<ReturnType<typeof startSetup>>,
	origin = new URL(setupUrl).origin,
) {
	return fetch(new URL('begin', setupUrl), {
		method: 'POST',
		headers: { origin },
		body: new URLSearchParams({ token }),
	});
}

beforeEach(async () => {
	keychainEntries.clear();
	keychainUnavailable.value = false;
	await rm(testHome, { force: true, recursive: true });
});

afterEach(async () => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
	await rm(testHome, { force: true, recursive: true });
});

describe('stored session wallets', () => {
	it('ignores malformed metadata entries without dropping valid wallets', async () => {
		const directory = `${testHome}/.sugar-mcp`;
		await mkdir(directory, { recursive: true });
		const wallet = {
			id: 'saved-wallet',
			name: 'Daily bets',
			address: '0xabc',
			createdAt: '2026-11-11T00:00:00Z',
			source: 'created',
		};
		await writeFile(
			`${directory}/session-wallets.json`,
			JSON.stringify([
				null,
				{},
				{ ...wallet, source: 'invalid' },
				{ ...wallet, address: 7 },
				wallet,
			]),
		);
		expect(await session.listSessionWallets()).toEqual([wallet]);
	});
});

describe('session wallet setup', () => {
	it('stores a newly created wallet in the OS keychain after local confirmation', async () => {
		const setup = await startSetup();
		const { setupUrl } = setup;
		const landing = await fetch(setupUrl);
		expect(landing.headers.get('referrer-policy')).toBe('same-origin');
		const landingHtml = await landing.text();
		expect(landingHtml).not.toContain('<meta name="referrer"');
		expect(landingHtml).not.toContain('<code class="recovery">');
		expect((await beginSetup(setup, 'https://example.test')).status).toBe(403);
		const page = await (await beginSetup(setup)).text();
		expect((await beginSetup(setup)).status).toBe(403);
		const state = page.match(/name="state" value="([0-9a-f]+)"/u)?.[1];
		const mnemonic = page.match(/<code class="recovery">([^<]+)<\/code>/u)?.[1];

		expect(state).toMatch(crypto.HEX_32_BYTE_PATTERN);
		expect(mnemonic?.split(' ')).toHaveLength(24);
		expect(page).toContain('SUGAR MCP');
		expect(page).toContain('shared by Sugar mainnet and testnet');
		expect(page).not.toContain('<span class="badge">testnet</span>');
		expect(page).toContain('color-scheme:light dark');

		const response = await fetch(`${setupUrl}save`, {
			method: 'POST',
			headers: { origin: new URL(setupUrl).origin },
			body: new URLSearchParams({
				state: state!,
				mnemonic: mnemonic!,
				name: 'Daily bets',
				confirmed: 'on',
			}),
		});

		expect(response.ok).toBe(true);
		const savedPage = await response.text();
		expect(savedPage).toContain('Session wallet ready');
		expect(savedPage).toContain('both Sugar mainnet and testnet');
		expect(savedPage).toContain('~/.sugar-mcp/session-wallets.json');
		expect(savedPage).toContain('operating-system keychain');
		const wallet = await session.loadSessionWallet();
		expect(wallet).toEqual(
			expect.objectContaining({
				source: 'created',
				name: 'Daily bets',
				id: expect.stringMatching(/^[0-9a-f-]{36}$/u) as unknown,
				address: expect.stringMatching(/^0x/u) as unknown,
			}),
		);
		expect((await session.loadSessionSigner()).toSuiAddress()).toBe(wallet!.address);
		expect([...keychainEntries.keys()]).toEqual([`com.sugar.mcp:session-wallet:${wallet!.id}`]);
	});

	it('imports a standard Sui private key through the local setup page', async () => {
		const signer = Ed25519Keypair.generate();
		const setup = await startSetup();
		const { setupUrl } = setup;
		const page = await (await beginSetup(setup)).text();
		const state = page.match(/name="state" value="([0-9a-f]+)"/u)?.[1];

		expect(page).toContain('Import a Sui private key');
		expect(page).toContain('suiprivkey');

		const response = await fetch(`${setupUrl}import-private-key`, {
			method: 'POST',
			headers: { origin: new URL(setupUrl).origin },
			body: new URLSearchParams({
				state: state!,
				privateKey: signer.getSecretKey(),
				name: 'Imported wallet',
			}),
		});

		expect(response.ok).toBe(true);
		expect(await session.loadSessionWallet()).toEqual(
			expect.objectContaining({
				address: signer.toSuiAddress(),
				source: 'private-key',
				name: 'Imported wallet',
			}),
		);
		expect((await session.loadSessionSigner()).toSuiAddress()).toBe(signer.toSuiAddress());
	});

	it('keeps multiple named wallets and selects each signer by ID', async () => {
		const firstSigner = Ed25519Keypair.generate();
		const secondSigner = Ed25519Keypair.generate();
		const firstSetup = await startSetup();
		const firstPage = await (await beginSetup(firstSetup)).text();
		const firstState = firstPage.match(/name="state" value="([0-9a-f]+)"/u)?.[1];
		await fetch(`${firstSetup.setupUrl}import-private-key`, {
			method: 'POST',
			headers: { origin: new URL(firstSetup.setupUrl).origin },
			body: new URLSearchParams({
				state: firstState!,
				privateKey: firstSigner.getSecretKey(),
				name: 'First wallet',
			}),
		});

		const secondSetup = await startSetup();
		const secondPage = await (await beginSetup(secondSetup)).text();
		const secondState = secondPage.match(/name="state" value="([0-9a-f]+)"/u)?.[1];
		expect(secondPage).toContain(firstSigner.toSuiAddress());
		expect(secondPage).toContain('adds it to your local wallet list');

		const secondResponse = await fetch(`${secondSetup.setupUrl}import-private-key`, {
			method: 'POST',
			headers: { origin: new URL(secondSetup.setupUrl).origin },
			body: new URLSearchParams({
				state: secondState!,
				privateKey: secondSigner.getSecretKey(),
				name: 'Second wallet',
			}),
		});
		expect(secondResponse.ok).toBe(true);
		const wallets = await session.listSessionWallets();
		expect(wallets).toEqual([
			expect.objectContaining({
				name: 'First wallet',
				address: firstSigner.toSuiAddress(),
			}),
			expect.objectContaining({
				name: 'Second wallet',
				address: secondSigner.toSuiAddress(),
			}),
		]);
		assert.isDefined(wallets[0]);
		assert.isDefined(wallets[1]);
		expect((await session.loadSessionSigner(wallets[0].id)).toSuiAddress()).toBe(
			firstSigner.toSuiAddress(),
		);
		expect((await session.loadSessionSigner(wallets[1].id)).toSuiAddress()).toBe(
			secondSigner.toSuiAddress(),
		);
	});

	it('removes the launcher page only after the setup page presents the launch token', async () => {
		const setup = await startSetup();
		const launcher = openBrowser.mock.lastCall![0];
		expect(existsSync(launcher)).toBe(true);
		await (await fetch(setup.setupUrl)).text();
		expect(existsSync(launcher)).toBe(true);
		await (await beginSetup(setup)).text();
		await vi.waitFor(() => {
			expect(existsSync(launcher)).toBe(false);
		});
	});

	it('rejects a session wallet name longer than the form limit and lets the user retry', async () => {
		const setup = await startSetup();
		const page = await (await beginSetup(setup)).text();
		const state = page.match(/name="state" value="([0-9a-f]+)"/u)?.[1];
		expect(page).toContain('maxlength="80"');

		const response = await fetch(`${setup.setupUrl}import-private-key`, {
			method: 'POST',
			headers: { origin: new URL(setup.setupUrl).origin },
			body: new URLSearchParams({
				state: state!,
				privateKey: Ed25519Keypair.generate().getSecretKey(),
				name: 'x'.repeat(81),
			}),
		});

		expect(response.status).toBe(400);
		const retryPage = await response.text();
		expect(retryPage).toContain('Session wallet name must be at most 80 characters.');
		expect(retryPage).toContain(`name="state" value="${state!}"`);
		expect(await session.listSessionWallets()).toEqual([]);

		const retry = await fetch(`${setup.setupUrl}import-private-key`, {
			method: 'POST',
			headers: { origin: new URL(setup.setupUrl).origin },
			body: new URLSearchParams({
				state: state!,
				privateKey: Ed25519Keypair.generate().getSecretKey(),
				name: 'Corrected',
			}),
		});
		expect(retry.status).toBe(200);
		expect(await session.listSessionWallets()).toMatchObject([{ name: 'Corrected' }]);
	});

	it('uses the setup timeout environment value', async () => {
		vi.stubEnv(session.SESSION_SETUP_TIMEOUT_MS_ENV, '1234');
		const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
		const setup = await startSetup();
		const { setupUrl } = setup;
		const page = await (await beginSetup(setup)).text();
		const state = page.match(/name="state" value="([0-9a-f]+)"/u)?.[1];
		const privateKey = Ed25519Keypair.generate().getSecretKey();

		expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 1234);

		await fetch(`${setupUrl}import-private-key`, {
			method: 'POST',
			headers: { origin: new URL(setupUrl).origin },
			body: new URLSearchParams({
				state: state!,
				privateKey,
				name: 'Timeout test',
			}),
		});
	});

	it('rejects an invalid setup timeout environment value', async () => {
		vi.stubEnv(session.SESSION_SETUP_TIMEOUT_MS_ENV, '0');

		await expect(session.createSessionWalletSetup()).rejects.toThrow(
			'Session wallet setup timeout must be a positive integer.',
		);
	});

	it('reports unavailable secure storage when keyring cannot be loaded', async () => {
		keychainUnavailable.value = true;

		const setup = await startSetup();
		const { setupUrl } = setup;
		const page = await (await beginSetup(setup)).text();
		const state = page.match(/name="state" value="([0-9a-f]+)"/u)?.[1];
		const privateKey = Ed25519Keypair.generate().getSecretKey();

		const response = await fetch(`${setupUrl}import-private-key`, {
			method: 'POST',
			headers: { origin: new URL(setupUrl).origin },
			body: new URLSearchParams({
				state: state!,
				privateKey,
				name: 'Unavailable keyring',
			}),
		});

		expect(response.ok).toBe(false);
		expect(await response.text()).toContain(
			'Session wallet secure storage is unavailable. Configure the operating-system keychain and retry.',
		);
	});
});
