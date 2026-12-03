// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as runtime from '../../../src/runtime/index.js';
import {
	buildCoinflipTransactionTool,
	buildSweetHouseDepositTransactionTool,
} from '../../../src/tools/handlers/index.js';
import { loadSessionSigner, loadSessionWallet } from '../../../src/wallet/session-storage.js';
import { mockOfflineBuild, resolvedPackage } from '../../offline-build.js';

vi.mock(import('../../../src/wallet/session-storage.js'), async (importOriginal) => ({
	...(await importOriginal()),
	loadSessionWallet: vi.fn<typeof loadSessionWallet>(),
	loadSessionSigner: vi.fn<typeof loadSessionSigner>(),
}));

const sessionWalletId = 'c2ab07ab-62cb-466c-9fbe-a5432c6decc3';

const input = {
	mode: 'execute',
	executionWallet: 'session',
	sessionWalletId,
	owner: '0x1',
} as const;

const signer = Ed25519Keypair.generate();

const wallet = {
	id: sessionWalletId,
	name: 'test',
	address: signer.toSuiAddress(),
	createdAt: '2026-01-01T00:00:00Z',
	source: 'created',
} as const;

function buildNamedSession(packageId: string) {
	const bundle = runtime.createSugarClient({ network: 'testnet' });
	vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
	mockOfflineBuild();
	const resolution = vi
		.spyOn(bundle.client.core.mvr, 'resolvePackage')
		.mockResolvedValue({ package: packageId });
	const submit = vi
		.spyOn(runtime, 'executeSessionTransaction')
		.mockResolvedValue({ address: wallet.address, digest: 'offline', status: 'success' });
	const result = buildCoinflipTransactionTool({
		...input,
		owner: wallet.address,
		side: 'heads',
		stake: 1,
	});
	return { result, submit, resolution };
}

describe('session transaction owner', () => {
	beforeEach(() => {
		vi.mocked(loadSessionWallet).mockReset().mockResolvedValue(wallet);
		vi.mocked(loadSessionSigner).mockReset().mockResolvedValue(signer);
	});

	it('submits the verified bytes of a default named Coinflip game', async () => {
		const { result, submit, resolution } = buildNamedSession(resolvedPackage);
		await expect(result).resolves.toMatchObject({
			structuredContent: { summary: { sender: wallet.address }, execution: { digest: 'offline' } },
		});
		expect(resolution).toHaveBeenCalledExactlyOnceWith({ package: '@suigar/coinflip' });
		expect(submit).toHaveBeenCalledOnce();
		expect(submit.mock.calls[0]?.[0].transaction).toBeInstanceOf(Uint8Array);
	});

	it('rejects a resolved game package mismatch before submission', async () => {
		const { result, submit } = buildNamedSession('0x43');
		await expect(result).rejects.toThrow('unexpected action');
		expect(submit).not.toHaveBeenCalled();
	});

	describe.each([
		['games', () => buildCoinflipTransactionTool({ ...input, side: 'heads', stake: 1 })],
		[
			'SweetHouse transactions',
			() => buildSweetHouseDepositTransactionTool({ ...input, amount: 1 }),
		],
	] as const)('%s', (operation, build) => {
		it('reports a missing wallet before loading its signer', async () => {
			vi.mocked(loadSessionWallet).mockResolvedValue(null);
			await expect(build()).rejects.toThrow(
				`No session wallet exists. Call "setup_session_wallet" first, then fund its address before executing ${operation}.`,
			);
			expect(loadSessionWallet).toHaveBeenCalledWith(sessionWalletId);
			expect(loadSessionSigner).not.toHaveBeenCalled();
		});

		it('reports a signer mismatch before checking the requested owner', async () => {
			vi.mocked(loadSessionWallet).mockResolvedValue({ ...wallet, address: '0x2' });
			await expect(build()).rejects.toThrow(
				`The saved session wallet address does not match its keychain signer. Recover the intended wallet with "setup_session_wallet" before executing ${operation}.`,
			);
			expect(loadSessionSigner).toHaveBeenCalledWith(sessionWalletId);
		});

		it('rejects a requested owner different from the verified signer', async () => {
			await expect(build()).rejects.toThrow(
				new RangeError(
					'owner must match the local session wallet address when executionWallet is "session".',
				),
			);
		});
	});
});
