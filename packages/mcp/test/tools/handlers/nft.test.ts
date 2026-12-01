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
