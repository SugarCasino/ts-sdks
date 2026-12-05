// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import { describe, expect, it, vi } from 'vitest';
import { previewTransaction } from '../src/host/preview.js';

const SIGNER = `0x${'a'.repeat(64)}`;

const OTHER = `0x${'b'.repeat(64)}`;

const USDC = '0x5::usdc::USDC';

const GAS = { computationCost: '1000', storageCost: '3000', storageRebate: '2500' };

const GAS_COIN = `0x${'9'.repeat(64)}`;

const NFT = `0x${'c'.repeat(64)}`;

const TICKET = `0x${'d'.repeat(64)}`;

function effects(changedObjects: Array<object> = []) {
	return {
		gasUsed: GAS,
		gasObject: { objectId: GAS_COIN },
		changedObjects: [
			{ objectId: GAS_COIN, outputState: 'ObjectWrite', idOperation: 'None' },
			...changedObjects,
		],
	};
}

describe('previewTransaction', () => {
	it('keeps the signer balance changes and the fee after the storage rebate', async () => {
		const client = fakeClient({
			Transaction: {
				status: { success: true, error: null },
				balanceChanges: [
					{ coinType: USDC, address: SIGNER, amount: '-1000000' },
					{ coinType: USDC, address: OTHER, amount: '1000000' },
				],
				effects: effects(),
				objectTypes: {},
			},
		});

		await expect(
			previewTransaction([client], 'sui:testnet', new Uint8Array(), SIGNER),
		).resolves.toStrictEqual({
			status: 'success',
			error: null,
			balanceChanges: [{ coinType: USDC, symbol: 'USDC', decimals: 6, amount: -1_000_000n }],
			objectChanges: [],
			networkFee: 1500n,
			names: {},
		});
	});

	it('keeps the preview when a SuiNS lookup fails', async () => {
		const client = fakeClient(
			{
				Transaction: {
					status: { success: true, error: null },
					balanceChanges: [],
					effects: effects(),
					objectTypes: {},
				},
			},
			() => Promise.reject(new Error('offline')),
		);

		await expect(
			previewTransaction([client], 'sui:testnet', new Uint8Array(), SIGNER),
		).resolves.toMatchObject({ status: 'success', names: {} });
	});

	it('shows objects leaving the account, created objects and their owners, without the gas coin', async () => {
		const client = fakeClient({
			Transaction: {
				status: { success: true, error: null },
				balanceChanges: [],
				effects: effects([
					{
						objectId: NFT,
						outputState: 'ObjectWrite',
						idOperation: 'None',
						inputOwner: { AddressOwner: SIGNER },
						outputOwner: { AddressOwner: OTHER },
					},
					{
						objectId: TICKET,
						outputState: 'ObjectWrite',
						idOperation: 'Created',
						inputOwner: null,
						outputOwner: { AddressOwner: SIGNER },
					},
				]),
				objectTypes: { [NFT]: '0x5::nft::Nft' },
			},
		});

		const preview = await previewTransaction([client], 'sui:testnet', new Uint8Array(), SIGNER);

		expect(preview).toMatchObject({
			objectChanges: [
				{ objectId: NFT, objectType: '0x5::nft::Nft', change: 'transferred', owner: OTHER },
				{ objectId: TICKET, objectType: null, change: 'created', owner: 'you' },
			],
			names: { [OTHER]: 'bob.sui' },
		});
	});

	it('explains a transaction that would fail', async () => {
		const client = fakeClient({
			FailedTransaction: {
				status: { success: false, error: { message: 'MoveAbort in play_v2' } },
				balanceChanges: [],
				effects: effects(),
				objectTypes: {},
			},
		});

		await expect(
			previewTransaction([client], 'sui:testnet', new Uint8Array(), SIGNER),
		).resolves.toMatchObject({
			status: 'failure',
			error: 'MoveAbort in play_v2',
		});
	});

	it('is unavailable without a client for the chain or when the simulation fails', async () => {
		const client = fakeClient(new Error('offline'));

		await expect(
			previewTransaction([client], 'sui:mainnet', new Uint8Array(), SIGNER),
		).resolves.toMatchObject({
			status: 'unavailable',
		});
		await expect(
			previewTransaction([client], 'sui:testnet', new Uint8Array(), SIGNER),
		).resolves.toStrictEqual({
			status: 'unavailable',
			reason: 'offline',
		});
	});
});

function fakeClient(
	result: object,
	defaultNameServiceName = ({ address }: { address: string }) =>
		Promise.resolve({ data: { name: address === OTHER ? 'bob.sui' : null } }),
) {
	const client = {
		network: 'testnet',
		core: {
			simulateTransaction: vi.fn<() => Promise<object>>(() =>
				result instanceof Error ? Promise.reject(result) : Promise.resolve(result),
			),
			getCoinMetadata: vi.fn<() => Promise<object>>(() =>
				Promise.resolve({ coinMetadata: { symbol: 'USDC', decimals: 6 } }),
			),
			defaultNameServiceName,
		},
	};
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the methods the preview calls.
	return client as unknown as ClientWithCoreApi;
}
