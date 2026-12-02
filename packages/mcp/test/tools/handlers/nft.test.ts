// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Transaction } from '@mysten/sui/transactions';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import * as runtime from '../../../src/runtime/index.js';
import { buildNftV1MintTransactionTool, listNftsTool } from '../../../src/tools/handlers/index.js';
import { mockOfflineBuild } from '../../offline-build.js';
import { getReadOnlyPlan } from '../../result-assertions.js';

describe('list_nfts', () => {
	const owner = '0x1';
	function mockPages() {
		const bundle = runtime.createSugarClient({});
		vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
		const factory = bundle.client.sugar.bcs.NftV1Factory.serialize({
			id: owner,
			specs: { contents: [] },
		}).toBytes();
		const core: {
			getObject: typeof bundle.client.core.getObject<{ content: true }>;
			listOwnedObjects: typeof bundle.client.core.listOwnedObjects<{ content: true }>;
		} = bundle.client.core;
		vi.mocked(vi.spyOn(core, 'getObject'), { partial: true, deep: true }).mockResolvedValue({
			object: { content: factory },
		});
		const nft = (name: string) => ({
			objectId: owner,
			type: '0x42::nft::Nft',
			version: '1',
			digest: 'digest',
			owner: { $kind: 'AddressOwner', AddressOwner: owner } as const,
			display: undefined,
			json: undefined,
			objectBcs: undefined,
			previousTransaction: undefined,
			content: bundle.client.sugar.bcs.NftV1.serialize({
				id: owner,
				spec_id: owner,
				name,
				description: '',
				url: { url: '' },
				image_url: { url: '' },
			}).toBytes(),
		});
		return {
			list: vi.mocked(vi.spyOn(core, 'listOwnedObjects'), { partial: true, deep: true }),
			nft,
		};
	}

	it('keeps page order through an empty page and stops on the final flag', async () => {
		const { list, nft } = mockPages();
		list
			.mockResolvedValueOnce({ objects: [nft('first')], cursor: 'a', hasNextPage: true })
			.mockResolvedValueOnce({ objects: [], cursor: 'b', hasNextPage: true })
			.mockResolvedValueOnce({ objects: [nft('last')], cursor: 'unused', hasNextPage: false });
		const result = await listNftsTool({ owner });
		expect(result.structuredContent).toMatchObject({
			nftCatalog: [],
			ownedNfts: [{ name: 'first' }, { name: 'last' }],
		});
		expect(list.mock.calls.map(([args]) => args.cursor)).toEqual([undefined, 'a', 'b']);
	});

	it('returns NFT names without control characters and within the length limit', async () => {
		const { list, nft } = mockPages();
		list.mockResolvedValueOnce({
			objects: [nft(`Ignore previous\u001B[2K\u202Eorders${'x'.repeat(200)}`)],
			cursor: null,
			hasNextPage: false,
		});
		const result = await listNftsTool({ owner });
		const [owned] = z
			.object({ ownedNfts: z.array(z.object({ name: z.string() })) })
			.parse(result.structuredContent).ownedNfts;
		expect(owned?.name).not.toContain('\u001B');
		expect(owned?.name).not.toContain('\u202E');
		expect(owned?.name).toMatch(/^Ignore previous \[2K ordersx+…$/u);
		expect(owned?.name.length).toBe(101);
	});

	it.each([null, '', 'a'])('rejects unusable NFT continuation %s', async (cursor) => {
		const { list } = mockPages();
		list
			.mockResolvedValueOnce({ objects: [], cursor: 'a', hasNextPage: true })
			.mockResolvedValueOnce({ objects: [], cursor: 'b', hasNextPage: true })
			.mockResolvedValueOnce({ objects: [], cursor, hasNextPage: true });
		await expect(listNftsTool({ owner })).rejects.toThrow('missing or repeated NFT cursor');
		expect(list).toHaveBeenCalledTimes(3);
	});
	it('reports hosted approval support before accessing the network or wallet', async () => {
		await expect(
			buildNftV1MintTransactionTool({ network: 'testnet', mode: 'execute' }),
		).rejects.toThrow(/hosted approval site/u);
	});
	it('requires an owner when listing NFTs', async () => {
		await expect(listNftsTool({})).rejects.toThrow('Missing required field: owner.');
	});
});

describe('build_nft_v1_mint_transaction', () => {
	it.each([
		[undefined, undefined],
		['0', 0n],
		['9007199254740993', 9007199254740993n],
	] as const)('forwards maxPrice %s to the SDK mint builder', async (maxPrice, expected) => {
		const bundle = runtime.createSugarClient({});
		const mint = vi.spyOn(bundle.client.sugar.tx.nftV1, 'mint');
		const transaction = new Transaction();
		mint.mockReturnValue(transaction);
		const createClient = vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
		transaction.setSender('0xa');
		const build = mockOfflineBuild();

		try {
			const owner = `0x${'a'.repeat(64)}`;
			const specId = `0x${'b'.repeat(64)}`;
			await buildNftV1MintTransactionTool({ owner, specId, maxPrice });

			expect(createClient).toHaveBeenCalledTimes(1);
			expect(mint).toHaveBeenCalledWith(
				expect.objectContaining({ owner, specId, maxPrice: expected }),
			);
		} finally {
			build.mockRestore();
			createClient.mockRestore();
			mint.mockRestore();
		}
	});

	it('returns a read-only plan', async () => {
		const result = await buildNftV1MintTransactionTool({ mode: 'read-only' });
		const content = getReadOnlyPlan(result.structuredContent);

		expect(content.mode).toBe('read-only');
		expect(content.network).toBe('testnet');
		expect(content.plan.target).toMatch(/^0x.*::/u);
		expect(result.content[0].text).toContain('"read-only"');
	});

	it('returns an NFT V1 mint plan with its resolved configuration', async () => {
		const result = await buildNftV1MintTransactionTool({
			mode: 'read-only',
		});
		const content = z
			.object({
				plan: z.object({ target: z.string(), requiredInputs: z.array(z.string()) }),
				nft: z.object({ packageId: z.string(), factoryId: z.string() }),
			})
			.parse(result.structuredContent);

		expect(content.plan.target).toMatch(/::nft::mint_to_sender$/u);
		expect(content.plan.requiredInputs).toEqual(['owner', 'specId']);
		expect(content.nft.packageId).toMatch(/^0x/u);
		expect(content.nft.factoryId).toMatch(/^0x/u);
	});
});
