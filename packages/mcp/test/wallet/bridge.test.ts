// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { existsSync, statSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { CoreClient, type SuiClientTypes } from '@mysten/sui/client';
import { Transaction, TransactionDataBuilder } from '@mysten/sui/transactions';
import { toBase64 } from '@mysten/sui/utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getExecutionStatusTool } from '../../src/tools/handlers/wallet.js';
import * as crypto from '../../src/utils/crypto.js';
import * as credentials from '../../src/wallet/credentials.js';
import * as bridge from '../../src/wallet/index.js';
import * as loopback from '../../src/wallet/loopback.js';
import { launchedUrl, openBrowser, testHome } from '../system-mocks.js';

const webOrigin = 'http://localhost:5173';
const address = `0x${'a'.repeat(64)}`;

const bridgeOrigin = (url: string, portParameter: string) => {
	const port = new URL(url).searchParams.get(portParameter);
	if (port == null || port === '') {
		throw new Error(`Missing ${portParameter} in bridge URL`);
	}
	return loopback.loopbackOrigin(port);
};

const postJson = (url: string, body: unknown) =>
	fetch(url, {
		method: 'POST',
		headers: {
			origin: webOrigin,
			'content-type': 'application/json',
		},
		body: JSON.stringify(body),
	});

const postChunks = (url: string, chunks: Array<Uint8Array>) =>
	new Promise<{ body: string; status: number }>((resolve, reject) => {
		const parsedUrl = new URL(url);
		const request = httpRequest(
			{
				hostname: parsedUrl.hostname,
				port: parsedUrl.port,
				path: `${parsedUrl.pathname}${parsedUrl.search}`,
				method: 'POST',
				headers: {
					origin: webOrigin,
					'content-type': 'application/json',
				},
			},
			(response) => {
				let body = '';
				response.setEncoding('utf8');
				response.on('data', (chunk: string) => {
					body += chunk;
				});
				response.on('end', () => {
					resolve({ body, status: response.statusCode ?? 0 });
				});
			},
		);
		request.on('error', reject);
		for (const chunk of chunks) {
			request.write(chunk);
		}
		request.end();
	});

async function checkInvalidCallbackBodies(origin: string) {
	const url = origin + '/callback';
	const invalid = { status: 400, body: JSON.stringify({ error: 'Invalid request' }) };
	await expect(
		Promise.all(
			['{', 'null', '[]'].map(async (body) => postChunks(url, [new TextEncoder().encode(body)])),
		),
	).resolves.toEqual([invalid, invalid, invalid]);
	await expect(postChunks(url, [new Uint8Array(16_385)])).rejects.toThrow('socket hang up');
}

async function buildApprovalBytes(sender: string): Promise<Uint8Array> {
	const transaction = new Transaction();
	transaction.setSender(sender);
	transaction.setGasBudget(1000000);
	transaction.setGasPrice(1);
	transaction.setGasPayment([
		{ objectId: '0x9', version: '1', digest: '11111111111111111111111111111111' },
	]);
	return transaction.build();
}

async function pairTestnetWallet() {
	await credentials.saveProfile({
		network: 'testnet',
		profile: {
			address,
			walletType: 'wallet',
			frontendOrigin: webOrigin,
			connectedAt: '2026-01-01T00:00:00Z',
		},
	});
}

async function setupApproval(timeoutMs?: number) {
	await pairTestnetWallet();
	const bytes = await buildApprovalBytes(address);
	const transactionBytesBase64 = toBase64(bytes);
	const approval = await bridge.createExecutionBridge({
		network: 'testnet',
		webOrigin,
		transactionBytesBase64,
		summary: { game: 'coinflip' },
		open: false,
		timeoutMs,
	});
	const { approvalUrl } = approval;
	if (approvalUrl == null) {
		throw new Error('A bridge that does not open the browser returns its approval URL.');
	}
	const origin = bridgeOrigin(approvalUrl, 'port');
	const state = new URL(approvalUrl).searchParams.get('state');
	const digest = TransactionDataBuilder.getDigestFromBytes(bytes);
	return {
		...approval,
		approvalUrl,
		origin,
		url: `${origin}/callback`,
		state,
		digest,
		transactionBytesBase64,
	};
}

function receiptFor(sender: string, digest: string) {
	return {
		$kind: 'Transaction',
		Transaction: {
			digest,
			sender,
			transaction: undefined,
			status: { success: true, error: null },
			signatures: [],
			epoch: null,
			timestampMs: null,
			checkpoint: null,
			balanceChanges: undefined,
			effects: undefined,
			events: undefined,
			objectTypes: undefined,
			bcs: undefined,
		},
	} satisfies SuiClientTypes.TransactionResult;
}

beforeEach(async () => {
	await rm(testHome, { force: true, recursive: true });
	vi.unstubAllEnvs();
	openBrowser.mockClear();
});

afterEach(async () => {
	await rm(testHome, { force: true, recursive: true });
	vi.unstubAllEnvs();
});

describe('wallet loopback bridges', () => {
	it('requires a valid login handshake before accepting a matching callback', async () => {
		const login = await bridge.createLoginBridge({
			network: 'testnet',
			webOrigin,
			open: false,
		});
		const url = new URL(login.url);
		expect(url.pathname).toBe('/connection');
		const origin = bridgeOrigin(login.url, 'port');
		await checkInvalidCallbackBodies(origin);
		expect(url.searchParams.get('action')).toBe('login');
		expect(url.searchParams.has('network')).toBe(false);
		const state = url.searchParams.get('state');
		expect(state).toMatch(crypto.HEX_32_BYTE_PATTERN);

		await expect(
			postJson(`${origin}/callback`, {
				state,
				address,
				walletType: 'wallet',
			}),
		).resolves.toMatchObject({ status: 400 });
		await expect(
			fetch(`${origin}/handshake?state=not-the-pairing-state`, {
				headers: { origin: webOrigin },
			}),
		).resolves.toMatchObject({ status: 403 });
		await expect(
			fetch(`${origin}/handshake?state=${state}`, {
				headers: { origin: webOrigin },
			}),
		).resolves.toMatchObject({ status: 200 });
		await expect(
			postJson(`${origin}/callback`, {
				state,
				address: 'invalid address',
				walletType: 'wallet',
			}),
		).resolves.toMatchObject({ status: 400 });
		await expect(
			postJson(`${origin}/callback`, {
				state,
				address: `  0X${'A'.repeat(64)}  `,
				walletType: 'wallet',
			}),
		).resolves.toMatchObject({ status: 200 });
		await expect(login.done).resolves.toMatchObject({
			address,
			walletType: 'wallet',
			frontendOrigin: webOrigin,
		});
		expect((await credentials.loadCredentials()).profiles.testnet?.address).toBe(address);
	});

	it('returns an approval request only to the paired frontend and records rejection', async () => {
		const { approvalUrl, origin, state, requestId, transactionBytesBase64 } = await setupApproval();
		await checkInvalidCallbackBodies(origin);
		const url = new URL(approvalUrl);
		expect(url.pathname).toBe('/approval');
		expect(url.searchParams.has('network')).toBe(false);
		expect(bridge.getExecutionStatus(requestId)).toEqual({
			requestId,
			network: 'testnet',
			status: 'pending',
		});

		await expect(fetch(`${origin}/request?state=${state}`)).resolves.toMatchObject({
			status: 403,
		});
		const request = await fetch(`${origin}/request?state=${state}`, {
			headers: { origin: webOrigin },
		});
		expect(await request.json()).toMatchObject({
			requestId,
			network: 'testnet',
			address,
			transactionBytesBase64,
		});
		await expect(
			postJson(`${origin}/callback`, { state, address, rejected: true }),
		).resolves.toMatchObject({ status: 200 });
		expect(bridge.getExecutionStatus(requestId)).toEqual({
			requestId,
			network: 'testnet',
			status: 'rejected',
		});
	});

	it.each([
		{ sender: address, expectedStatus: 'approved' },
		{ sender: `0x${'b'.repeat(64)}`, expectedStatus: 'failed' },
	])(
		'sets approval to $expectedStatus for a receipt from $sender',
		async ({ sender, expectedStatus }) => {
			const { url, state, digest, requestId } = await setupApproval();
			const receipt = Promise.withResolvers<SuiClientTypes.TransactionResult>();
			const waitForTransaction = vi
				.spyOn(CoreClient.prototype, 'waitForTransaction')
				.mockReturnValueOnce(receipt.promise);
			expect((await postJson(url, { state, address, digest: 'unrelated' })).status).toBe(400);
			expect(waitForTransaction).not.toHaveBeenCalled();
			expect((await postJson(url, { state, address, digest })).ok).toBe(true);
			expect(waitForTransaction.mock.calls[0]?.[0]).toMatchObject({ digest });
			expect(waitForTransaction.mock.calls[0]?.[0].include).toBeUndefined();
			expect(bridge.getExecutionStatus(requestId)).toMatchObject({
				network: 'testnet',
				status: 'unconfirmed',
				digest,
			});
			expect((await postJson(url, { state, address, digest })).status).toBe(200);
			expect((await postJson(url, { state, address, digest: 'unrelated' })).status).toBe(409);
			expect((await postJson(url, { state, address, digest, rejected: true })).status).toBe(409);
			expect(waitForTransaction).toHaveBeenCalledOnce();
			receipt.resolve(receiptFor(sender, digest));
			await vi.waitFor(() => {
				expect(bridge.getExecutionStatus(requestId)).toMatchObject({
					network: 'testnet',
					status: expectedStatus,
				});
			});
		},
	);

	it('recovers the submitted receipt after the approval window closes', async () => {
		const { url, state, digest, requestId } = await setupApproval(300);
		const lookup = vi
			.spyOn(CoreClient.prototype, 'waitForTransaction')
			.mockRejectedValueOnce(new Error('Provider unavailable'));
		expect((await postJson(url, { state, address, digest })).ok).toBe(true);
		await delay(350);
		expect(bridge.getExecutionStatus(requestId)).toMatchObject({
			network: 'testnet',
			status: 'unconfirmed',
			digest,
		});
		await credentials.setDefaultNetwork('mainnet');
		lookup.mockResolvedValueOnce(receiptFor(address, digest));
		const result = await getExecutionStatusTool({ requestId });
		const expected = {
			network: 'testnet',
			config: { network: 'testnet', providerUrl: 'https://fullnode.testnet.sui.io:443' },
			execution: { requestId, network: 'testnet', status: 'approved', digest },
		};
		expect(result.structuredContent).toMatchObject(expected);
		expect(JSON.parse(result.content[0].text)).toMatchObject(expected);
		await getExecutionStatusTool({ requestId });
		expect(lookup).toHaveBeenCalledTimes(2);
		expect(lookup).toHaveBeenLastCalledWith(expect.objectContaining({ digest }));
	});

	it('rejects a mismatched explicit transaction sender before opening approval', async () => {
		await pairTestnetWallet();
		const bytes = await buildApprovalBytes('0xb');
		await expect(
			bridge.createExecutionBridge({
				network: 'testnet',
				webOrigin,
				transactionBytesBase64: toBase64(bytes),
				summary: { sender: address },
				timeoutMs: 300,
			}),
		).rejects.toThrow(
			new RangeError(
				'Transaction sender must match the paired wallet address on testnet. Use the paired address as "owner" or call "sugar_login" to pair the intended wallet.',
			),
		);
		expect(openBrowser).not.toHaveBeenCalled();
	});

	it('retains the request network when the wallet reports failure', async () => {
		const { url, state, requestId } = await setupApproval();
		await expect(
			postJson(url, { state, address, error: 'Wallet unavailable' }),
		).resolves.toMatchObject({ status: 200 });
		expect(bridge.getExecutionStatus(requestId)).toEqual({
			requestId,
			network: 'testnet',
			status: 'failed',
			error: 'Wallet unavailable',
		});
	});

	it('bounds and flattens the wallet failure text returned to the client', async () => {
		const { url, state, requestId } = await setupApproval();
		await postJson(url, { state, address, error: `line\n\u001B[31m${'x'.repeat(500)}` });
		const { error } = bridge.getExecutionStatus(requestId)!;
		expect(error).not.toMatch(/\p{Cc}/u);
		expect(error!.length).toBeLessThanOrEqual(bridge.MAX_WALLET_ERROR_LENGTH + 1);
		expect(error).toMatch(/^line \[31mx+…$/u);
	});

	it('strips Unicode format characters from the wallet failure text', async () => {
		const { url, state, requestId } = await setupApproval();
		await postJson(url, { state, address, error: 'safe\u202Etxt.exe\u200B' });
		expect(bridge.getExecutionStatus(requestId)?.error).toBe('safe txt.exe');
	});

	it('retains the request network when approval expires without a submission', async () => {
		const { requestId } = await setupApproval(20);
		await vi.waitFor(() => {
			expect(bridge.getExecutionStatus(requestId)).toEqual({
				requestId,
				network: 'testnet',
				status: 'expired',
			});
		});
	});
	it('requires browser confirmation before removing the selected wallet profile', async () => {
		await credentials.saveProfile({
			network: 'testnet',
			profile: {
				address,
				walletType: 'wallet',
				frontendOrigin: webOrigin,
				connectedAt: '2026-01-01T00:00:00.000Z',
			},
		});
		const logout = await bridge.createLogoutBridge({
			network: 'testnet',
			all: false,
			webOrigin,
			open: false,
		});
		const url = new URL(logout.url);
		expect(url.pathname).toBe('/connection');
		expect(url.searchParams.get('action')).toBe('logout');
		expect(url.searchParams.has('network')).toBe(false);
		const origin = bridgeOrigin(logout.url, 'port');
		await checkInvalidCallbackBodies(origin);
		const state = url.searchParams.get('state');

		await expect(fetch(`${origin}/request?state=${state}`)).resolves.toMatchObject({ status: 403 });
		const request = await fetch(`${origin}/request?state=${state}`, {
			headers: { origin: webOrigin },
		});
		expect(await request.json()).toEqual({ network: 'testnet', all: false });
		expect((await credentials.loadCredentials()).profiles.testnet).toBeDefined();
		await expect(postJson(`${origin}/callback`, { state })).resolves.toMatchObject({ status: 200 });
		await expect(logout.done).resolves.toEqual({
			network: 'testnet',
			all: false,
		});
		expect((await credentials.loadCredentials()).profiles.testnet).toBeUndefined();
	});

	it('opens bridge URLs by default and accepts explicit open opt-out', async () => {
		const login = await bridge.createLoginBridge({
			network: 'testnet',
			webOrigin,
		});
		const launcher = openBrowser.mock.lastCall![0];
		expect(launcher).not.toContain('state=');
		expect(statSync(launcher).mode & 0o777).toBe(0o600);
		expect(launchedUrl(launcher)).toBe(login.url);
		login.close();
		await vi.waitFor(() => {
			expect(existsSync(launcher)).toBe(false);
		});

		openBrowser.mockClear();
		const logout = await bridge.createLogoutBridge({
			network: 'testnet',
			all: false,
			webOrigin,
			open: false,
		});
		expect(openBrowser).not.toHaveBeenCalled();
		logout.close();
	});

	it('uses env and explicit bridge limits for expiration and request body size', async () => {
		vi.stubEnv('SUGAR_MCP_BRIDGE_TIMEOUT_MS', '1');
		const login = await bridge.createLoginBridge({
			network: 'testnet',
			webOrigin,
			open: false,
		});
		await expect(login.done).rejects.toThrow('Wallet login expired. Start login again.');

		await expect(
			bridge.createLoginBridge({
				network: 'testnet',
				webOrigin,
				maxBodyBytes: 0,
				open: false,
			}),
		).rejects.toThrow('Maximum bridge request body size must be a positive integer.');
		await expect(
			bridge.createLoginBridge({
				network: 'testnet',
				webOrigin,
				maxBodyBytes: bridge.MAX_BODY_BYTES + 1,
				open: false,
			}),
		).rejects.toThrow(`Maximum bridge request body size must be at most ${bridge.MAX_BODY_BYTES}.`);
	});

	it('removes the launcher page only after the paired page proves the bridge state', async () => {
		const login = await bridge.createLoginBridge({ network: 'testnet', webOrigin });
		const launcher = openBrowser.mock.lastCall![0];
		const origin = bridgeOrigin(login.url, 'port');
		const state = new URL(login.url).searchParams.get('state');
		try {
			await expect(fetch(`${origin}/handshake?state=${state}`)).resolves.toMatchObject({
				status: 403,
			});
			expect(existsSync(launcher)).toBe(true);
			await expect(
				fetch(`${origin}/handshake?state=${'0'.repeat(64)}`, { headers: { origin: webOrigin } }),
			).resolves.toMatchObject({ status: 403 });
			expect(existsSync(launcher)).toBe(true);
			await expect(
				fetch(`${origin}/handshake?state=${state}`, { headers: { origin: webOrigin } }),
			).resolves.toMatchObject({ status: 200 });
			await vi.waitFor(() => {
				expect(existsSync(launcher)).toBe(false);
			});
		} finally {
			login.close();
		}
	});

	it('returns the approval URL only when the browser could not open it', async () => {
		await pairTestnetWallet();
		const transactionBytesBase64 = toBase64(await buildApprovalBytes(address));
		const request = {
			network: 'testnet' as const,
			webOrigin,
			transactionBytesBase64,
			summary: { game: 'coinflip' },
			timeoutMs: 1000,
		};
		const opened = await bridge.createExecutionBridge(request);
		expect(opened).not.toHaveProperty('approvalUrl');
		expect(new URL(launchedUrl()).searchParams.get('state')).toMatch(/^[0-9a-f]{64}$/u);

		openBrowser.mockRejectedValueOnce(new Error('No browser'));
		const failed = await bridge.createExecutionBridge(request);
		expect(failed.approvalUrl).toMatch(/[?&]state=[0-9a-f]{64}(?:&|$)/u);
	});

	it('keeps finished approval statuses only for the retention window', async () => {
		const start = 1_000_000;
		const now = vi.spyOn(Date, 'now').mockReturnValue(start);
		try {
			const old = await setupApproval();
			await postJson(old.url, { state: old.state, address, rejected: true });
			now.mockReturnValue(start + bridge.EXECUTION_RETENTION_MS / 2);
			const recent = await setupApproval();
			await postJson(recent.url, { state: recent.state, address, rejected: true });
			now.mockReturnValue(start + bridge.EXECUTION_RETENTION_MS + 1);
			const pending = await setupApproval(1000);

			expect(bridge.getExecutionStatus(old.requestId)).toBeNull();
			expect(bridge.getExecutionStatus(recent.requestId)).toMatchObject({ status: 'rejected' });
			expect(bridge.getExecutionStatus(pending.requestId)).toMatchObject({ status: 'pending' });
		} finally {
			now.mockRestore();
		}
	});

	it('drops an unconfirmed approval and its receipt lookup after the retention window', async () => {
		const start = 1_000_000;
		const now = vi.spyOn(Date, 'now').mockReturnValue(start);
		const lookup = vi
			.spyOn(CoreClient.prototype, 'waitForTransaction')
			.mockRejectedValue(new Error('Provider unavailable'));
		try {
			const { url, state, digest, requestId } = await setupApproval(300);
			expect((await postJson(url, { state, address, digest })).ok).toBe(true);
			await delay(350);
			expect(bridge.getExecutionStatus(requestId)).toMatchObject({ status: 'unconfirmed' });
			now.mockReturnValue(start + bridge.EXECUTION_RETENTION_MS + 1);
			await setupApproval(1000);
			lookup.mockClear();

			await expect(bridge.refreshExecutionStatus(requestId)).resolves.toBeNull();
			expect(lookup).not.toHaveBeenCalled();
		} finally {
			now.mockRestore();
			lookup.mockRestore();
		}
	});

	it('decodes UTF-8 characters split across request chunks', async () => {
		const login = await bridge.createLoginBridge({
			network: 'testnet',
			webOrigin,
			open: false,
		});
		const url = new URL(login.url);
		const origin = bridgeOrigin(login.url, 'port');
		const state = url.searchParams.get('state');

		await expect(
			fetch(`${origin}/handshake?state=${state}`, {
				headers: { origin: webOrigin },
			}),
		).resolves.toMatchObject({ status: 200 });

		const payload = JSON.stringify({ state, address, walletType: 'wallet', note: '💰' });
		const encoded = new TextEncoder().encode(payload);
		const noteOffset = new TextEncoder().encode(payload.slice(0, payload.indexOf('💰'))).length;
		const response = await postChunks(origin + '/callback', [
			encoded.slice(0, noteOffset + 1),
			encoded.slice(noteOffset + 1),
		]);

		expect(response.status).toBe(200);
		await expect(login.done).resolves.toMatchObject({ address, walletType: 'wallet' });
	});

	it('rejects requests addressed to localhost instead of the bound loopback address', async () => {
		const login = await bridge.createLoginBridge({ network: 'testnet', webOrigin, open: false });
		const { port } = new URL(bridgeOrigin(login.url, 'port'));
		const state = new URL(login.url).searchParams.get('state');
		const status = await new Promise<number | undefined>((resolve, reject) => {
			httpRequest(
				{
					hostname: loopback.LOOPBACK_HOST,
					port,
					path: `/handshake?state=${state}`,
					headers: { host: `localhost:${port}`, origin: webOrigin },
				},
				(response) => {
					response.resume();
					resolve(response.statusCode);
				},
			)
				.on('error', reject)
				.end();
		});
		expect(status).toBe(403);
		login.close();
	});

	it('rejects every request after a successful login without saving again', async () => {
		const login = await bridge.createLoginBridge({ network: 'testnet', webOrigin, open: false });
		const origin = bridgeOrigin(login.url, 'port');
		const state = new URL(login.url).searchParams.get('state');
		const handshake = () =>
			fetch(`${origin}/handshake?state=${state}`, { headers: { origin: webOrigin } });

		await expect(handshake()).resolves.toMatchObject({ status: 200 });
		await expect(
			postJson(`${origin}/callback`, { state, address, walletType: 'wallet' }),
		).resolves.toMatchObject({ status: 200 });
		await expect(login.done).resolves.toMatchObject({ address });

		await expect(handshake()).resolves.toMatchObject({ status: 410 });
		await expect(
			postJson(`${origin}/callback`, {
				state,
				address: `0x${'b'.repeat(64)}`,
				walletType: 'zklogin',
			}),
		).resolves.toMatchObject({ status: 410 });
		expect((await credentials.loadCredentials()).profiles.testnet).toMatchObject({
			address,
			walletType: 'wallet',
		});
		login.close();
	});

	it('rejects request bodies larger than the configured limit', async () => {
		const login = await bridge.createLoginBridge({
			network: 'testnet',
			webOrigin,
			maxBodyBytes: 32,
			open: false,
		});
		const url = new URL(login.url);
		const origin = bridgeOrigin(login.url, 'port');
		const state = url.searchParams.get('state');
		const payload = new TextEncoder().encode(
			JSON.stringify({ state, address, walletType: 'wallet' }),
		);

		await expect(
			postChunks(origin + '/callback', [payload.slice(0, 16), payload.slice(16)]),
		).rejects.toThrow('socket hang up');
		login.close();
	});
});
