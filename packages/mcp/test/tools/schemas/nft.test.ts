// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { buildNftV1MintTransactionInputSchema } from '../../../src/tools/schemas/nft.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const owner = testAddress('a');
const specId = testAddress('b');

describe('NFT input schemas', () => {
	it.each(['0', '9007199254740993'])('accepts maxPrice %s as an exact string', (maxPrice) => {
		expect(
			buildNftV1MintTransactionInputSchema.parse({
				owner,
				specId,
				useGasCoin: true,
				maxPrice,
			}),
		).toMatchObject({ specId, useGasCoin: true, maxPrice });
	});

	it.each([0, '', '-1', '+1', '1.5', '1e3', '0x10', ' 1', '1\n'])(
		'rejects invalid maxPrice %j',
		(maxPrice) => {
			const result = buildNftV1MintTransactionInputSchema.safeParse({ owner, specId, maxPrice });
			expect(result.error?.issues[0]?.path).toEqual(['maxPrice']);
		},
	);

	it('accepts build inputs without a price cap', () => {
		expect(buildNftV1MintTransactionInputSchema.parse({ owner, specId }).maxPrice).toBeUndefined();
	});

	it('requires build inputs unless read-only planning is requested', () => {
		expect(buildNftV1MintTransactionInputSchema.parse({ mode: 'read-only' }).mode).toBe(
			'read-only',
		);
		expect(() => buildNftV1MintTransactionInputSchema.parse({ owner })).toThrow(
			/specId is required/u,
		);
	});

	it('rejects partner on NFT mints', () => {
		const schema = buildNftV1MintTransactionInputSchema;
		expect(schema.safeParse({ partner: `0x${'1'.repeat(64)}` }).error?.issues).toContainEqual(
			expect.objectContaining({ code: 'unrecognized_keys', keys: ['partner'] }),
		);
	});
});
