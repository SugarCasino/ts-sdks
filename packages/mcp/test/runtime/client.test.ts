// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { describe, expect, it, vi } from 'vitest';
import {
	buildTransactionResult,
	createSugarClient,
	executeSessionTransaction,
	getSugarPackageId,
	normalizeNetwork,
	resolveDefaultCoinType,
	resolveOwnerAddress,
	type SugarClientBundle,
} from '../../src/runtime/client.js';
import { assertPublicProviderUrl, getProviderUrl } from '../../src/runtime/provider.js';

const { dnsLookup } = vi.hoisted(() => ({
	dnsLookup: vi.fn<(host: string) => Promise<Array<{ address: string; family: number }>>>(),
}));

vi.mock('node:dns/promises', () => ({ lookup: dnsLookup }));

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const owner = testAddress('a');
const resolvedOwner = testAddress('b');
const customCoinType = `${testAddress('c')}::coin::COIN`;

type ResolveNameServiceAddress = SugarClientBundle['client']['core']['resolveNameServiceAddress'];

function createResolverBundle(resolveNameServiceAddress: ResolveNameServiceAddress) {
	const bundle = createSugarClient({ network: 'testnet' });
	vi.spyOn(bundle.client.core, 'resolveNameServiceAddress').mockImplementation(
		resolveNameServiceAddress,
	);
	return bundle;
}

describe('network resolution', () => {
	it('defaults to testnet and accepts supported networks', () => {
		expect(normalizeNetwork()).toBe('testnet');
		expect(normalizeNetwork('mainnet')).toBe('mainnet');
		expect(normalizeNetwork('testnet')).toBe('testnet');
	});

	it('rejects unsupported networks with an actionable error', () => {
		expect(() => normalizeNetwork('devnet')).toThrow(
			new RangeError('Unsupported network: devnet. Use one of: mainnet, testnet.'),
		);
	});

	it('uses default provider URLs unless one is provided', () => {
		expect(getProviderUrl({ network: 'testnet' })).toBe('https://fullnode.testnet.sui.io:443');
		expect(getProviderUrl({ network: 'mainnet', providerUrl: 'https://example.com' })).toBe(
			'https://example.com',
		);
		expect(getProviderUrl({ network: 'testnet', providerUrl: 'https://[2001:db8::1]:443' })).toBe(
			'https://[2001:db8::1]:443',
		);
	});

	it.each([
		'https://localhost:9000',
		'https://rpc.localhost.',
		'https://127.0.0.1',
		'https://0x7f.1',
		'https://10.1.2.3',
		'https://172.31.0.1',
		'https://192.168.1.1',
		'https://169.254.169.254',
		'https://0.0.0.0',
		'https://100.64.0.1',
		'https://[::1]',
		'https://[::]',
		'https://[fe80::1]',
		'https://[fd00::1]',
		'https://[::ffff:10.0.0.1]',
		'https://[::7f00:1]',
		'https://[64:ff9b::7f00:1]',
		'https://[2002:7f00:1::1]',
		'https://198.18.0.1',
		'https://224.0.0.1',
	])('rejects the private provider URL %s', (providerUrl) => {
		expect(() => getProviderUrl({ network: 'testnet', providerUrl })).toThrow(
			/^Invalid providerUrl: .+ Use a public HTTPS Sui gRPC endpoint or omit providerUrl\.$/u,
		);
	});

	it('rejects a provider host name that resolves to a private address', async () => {
		dnsLookup.mockResolvedValueOnce([{ address: '10.0.0.5', family: 4 }]);
		await expect(assertPublicProviderUrl('https://rpc.example.test')).rejects.toThrow(
			/^Invalid providerUrl: rpc\.example\.test is a loopback, private or link-local address/u,
		);
		dnsLookup.mockResolvedValueOnce([{ address: '203.0.113.7', family: 4 }]);
		await expect(assertPublicProviderUrl('https://rpc.example.test')).resolves.toBeUndefined();
		dnsLookup.mockRejectedValueOnce(new Error('ENOTFOUND'));
		await expect(assertPublicProviderUrl('https://missing.example.test')).resolves.toBeUndefined();
	});
});

describe('coin type resolution', () => {
	it('normalizes explicit and configured default coin types', () => {
		const { config } = createSugarClient({
			network: 'testnet',
			config: { coins: { sui: { coinType: '0x2::sui::SUI' } } },
		});

		expect(resolveDefaultCoinType({ config })).toBe(
			'0x0000000000000000000000000000000000000000000000000000000000000002::sui::SUI',
		);
		expect(resolveDefaultCoinType({ config, coinType: customCoinType })).toBe(customCoinType);
	});
});

describe('Sugar package id resolution', () => {
	const { config } = createSugarClient({ network: 'testnet' });

	it('reads the configured package id for a game through its package key', () => {
		const pvpConfig = {
			...config,
			sdk: { ...config.sdk, packageIds: { ...config.sdk.packageIds, pvpCoinflip: '0xpvp' } },
		};

		expect(getSugarPackageId({ config: pvpConfig, pkg: 'pvp-coinflip' })).toBe('0xpvp');
	});

	it('falls back to the MVR name except for nftV1', () => {
		const mvrConfig = {
			...config,
			sdk: { ...config.sdk, packageIds: { ...config.sdk.packageIds, nftV1: '' } },
		};

		expect(getSugarPackageId({ config: mvrConfig, pkg: 'pvp-coinflip' })).toBe(
			'@suigar/pvp-coinflip',
		);
		expect(getSugarPackageId({ config: mvrConfig, pkg: 'core' })).toBe('@suigar/core');
		expect(() => getSugarPackageId({ config: mvrConfig, pkg: 'nftV1' })).toThrow(RangeError);
	});
});

describe('owner resolution', () => {
	it('normalizes raw Sui addresses without a SuiNS lookup', async () => {
		const lookup = vi.fn<ResolveNameServiceAddress>();

		await expect(
			resolveOwnerAddress({ owner, bundle: createResolverBundle(lookup) }),
		).resolves.toBe(owner);
		await expect(
			resolveOwnerAddress({ owner: ` ${owner} `, bundle: createResolverBundle(lookup) }),
		).resolves.toBe(owner);
		expect(lookup).not.toHaveBeenCalled();
	});

	it('rejects an empty owner instead of resolving the zero address', async () => {
		await expect(
			resolveOwnerAddress({
				owner: '',
				bundle: createResolverBundle(vi.fn<ResolveNameServiceAddress>()),
			}),
		).rejects.toThrow(/Sui address or SuiNS name/u);
	});

	it('resolves SuiNS names and subnames before transaction construction', async () => {
		const lookup = vi.fn<ResolveNameServiceAddress>().mockResolvedValue({ address: resolvedOwner });

		await expect(
			resolveOwnerAddress({ owner: 'furbor.sui', bundle: createResolverBundle(lookup) }),
		).resolves.toBe(resolvedOwner);
		expect(lookup).toHaveBeenCalledWith({ name: 'furbor.sui' });

		await expect(
			resolveOwnerAddress({ owner: 'desk.furbor.sui', bundle: createResolverBundle(lookup) }),
		).resolves.toBe(resolvedOwner);
		expect(lookup).toHaveBeenLastCalledWith({ name: 'desk.furbor.sui' });
	});

	it('rejects invalid or unresolved SuiNS owners with actionable errors', async () => {
		await expect(
			resolveOwnerAddress({
				owner: 'not a name',
				bundle: createResolverBundle(() => Promise.resolve({ address: resolvedOwner })),
			}),
		).rejects.toThrow(/Sui address or SuiNS name/u);

		await expect(
			resolveOwnerAddress({
				owner: 'missing.sui',
				bundle: createResolverBundle(() => Promise.resolve({ address: null })),
			}),
		).rejects.toThrow(/did not resolve/u);
	});
});

describe('transaction summaries', () => {
	it('rejects invalid serialized bytes instead of returning an empty build summary', async () => {
		const { client, config } = createSugarClient({ network: 'testnet' });
		vi.spyOn(client.sugar, 'serializeTransactionToBase64').mockResolvedValue('AQ==');
		await expect(
			buildTransactionResult({
				mode: 'build',
				client,
				config,
				transaction: new Transaction(),
				context: {},
			}),
		).rejects.toThrow(Error);
	});

	it('lists shared, owned and receiving object IDs from the serialized inputs in order', async () => {
		const { client, config } = createSugarClient({ network: 'testnet' });
		const tx = new Transaction();
		const ref = { objectId: owner, version: '1', digest: '11111111111111111111111111111111' };
		tx.setSender(owner);
		tx.setGasBudget(1000);
		tx.setGasPrice(1);
		tx.setGasPayment([{ ...ref, objectId: '0x9' }]);
		tx.moveCall({
			target: '0x42::example::read',
			arguments: [
				tx.sharedObjectRef({ objectId: resolvedOwner, initialSharedVersion: 1, mutable: false }),
				tx.objectRef(ref),
				tx.receivingRef({ ...ref, objectId: testAddress('c') }),
			],
		});
		const { summary } = await buildTransactionResult({
			mode: 'build',
			client,
			config,
			transaction: tx,
			context: {},
		});
		expect(summary.objectInputs).toEqual([resolvedOwner, owner, testAddress('c')]);
	});

	it('preserves zero amounts and precision alongside the decoded build summary', async () => {
		const { client, config } = createSugarClient({ network: 'testnet' });
		const transaction = new Transaction();
		transaction.setSender(owner);
		transaction.setGasBudget(1000);
		transaction.setGasPrice(1);
		transaction.setGasPayment([
			{ objectId: '0x9', version: '1', digest: '11111111111111111111111111111111' },
		]);
		const { summary } = await buildTransactionResult({
			mode: 'build',
			client,
			config,
			transaction,
			context: {
				gasBudget: 0,
				stake: 0n,
				cashStake: '0',
				coinDecimals: 0,
				stakeDisplay: '',
				coinType: customCoinType,
			},
		});
		expect(summary).toMatchObject({
			sender: owner,
			gasBudget: '1000',
			coinType: customCoinType,
			cashStake: '0',
			stake: '0',
			coinDecimals: 0,
		});
		expect(summary).not.toHaveProperty('stakeDisplay');
	});
});

describe('session execution', () => {
	const transactionFields = {
		sender: owner,
		signatures: [],
		epoch: null,
		timestampMs: null,
		checkpoint: null,
		balanceChanges: undefined,
		effects: undefined,
		events: undefined,
		objectTypes: undefined,
		transaction: undefined,
		bcs: undefined,
	};

	it('signs and submits with the supplied session signer', async () => {
		const signer = Ed25519Keypair.generate();
		vi.spyOn(signer, 'toSuiAddress').mockReturnValue(owner);
		const signAndExecuteTransaction = vi
			.fn<SugarClientBundle['client']['signAndExecuteTransaction']>()
			.mockResolvedValue({
				$kind: 'Transaction',
				protoJson: undefined,
				Transaction: {
					digest: 'session-digest',
					...transactionFields,
					status: { success: true, error: null },
				},
			});
		const { client } = createSugarClient({ network: 'testnet' });
		vi.spyOn(client, 'signAndExecuteTransaction').mockImplementation(signAndExecuteTransaction);
		const transaction = new Transaction();

		await expect(
			executeSessionTransaction({
				transaction,
				client,
				signer,
			}),
		).resolves.toEqual({
			address: owner,
			digest: 'session-digest',
			status: 'success',
		});
		expect(signAndExecuteTransaction).toHaveBeenCalledWith({
			transaction,
			signer,
			include: { effects: true },
		});
	});

	it('reports an on-chain failed session execution without an approval flow', async () => {
		const signer = Ed25519Keypair.generate();
		vi.spyOn(signer, 'toSuiAddress').mockReturnValue(owner);
		const signAndExecuteTransaction = vi
			.fn<SugarClientBundle['client']['signAndExecuteTransaction']>()
			.mockResolvedValue({
				$kind: 'FailedTransaction',
				protoJson: undefined,
				FailedTransaction: {
					digest: 'failed-digest',
					...transactionFields,
					status: {
						success: false,
						error: { $kind: 'Unknown', Unknown: null, message: 'Insufficient gas' },
					},
				},
			});
		const { client } = createSugarClient({ network: 'testnet' });
		vi.spyOn(client, 'signAndExecuteTransaction').mockImplementation(signAndExecuteTransaction);

		await expect(
			executeSessionTransaction({
				transaction: new Transaction(),
				client,
				signer,
			}),
		).resolves.toEqual({
			address: owner,
			digest: 'failed-digest',
			status: 'failed',
			error: 'Insufficient gas',
		});
	});
});

describe('provider redirects', () => {
	it('does not follow a redirect from the provider', async () => {
		const fetchMock = vi
			.spyOn(globalThis, 'fetch')
			.mockRejectedValue(new TypeError('unexpected redirect'));
		try {
			const { client } = createSugarClient({
				network: 'testnet',
				providerUrl: 'https://rpc.example.com',
			});
			await expect(client.core.getBalance({ owner })).rejects.toThrow(/redirect/u);
			expect(fetchMock).toHaveBeenCalledWith(
				expect.stringContaining('https://rpc.example.com'),
				expect.objectContaining({ redirect: 'error' }),
			);
		} finally {
			fetchMock.mockRestore();
		}
	});
});
