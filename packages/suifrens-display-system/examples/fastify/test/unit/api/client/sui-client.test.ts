// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { ObjectError } from '@mysten/sui/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCESSORIES } from '@sugarcasino/suifrens-display-system/accessories';
import { getSuiFrenAccessories } from '../../../../src/api/client/sui-client.js';
import { ACCESSORIES_KEY_TYPE, ACCESSORY_TYPE } from '../../../../src/api/lib/config.js';
import { Accessory } from '../../../../src/api/lib/suifren-bcs.js';
import { client } from '../../../helpers/sui-client.js';

vi.mock('@mysten/sui/grpc', async () => (await import('../../../helpers/sui-client.js')).grpcMock);

beforeEach(() => {
	vi.resetAllMocks();
});

function mockEightPages(hasMore: boolean) {
	for (let page = 1; page <= 8; page++) {
		client.listDynamicFields.mockResolvedValueOnce({
			dynamicFields: [],
			cursor: String(page),
			hasNextPage: page < 8 || hasMore,
		});
	}
}

describe('gRPC accessory lookup', () => {
	it('gRPC accessory lookup follows pagination and dynamic-object names', async () => {
		const name = { type: ACCESSORIES_KEY_TYPE, bcs: new Uint8Array([1]) };
		client.listDynamicFields
			.mockResolvedValueOnce({
				dynamicFields: [{ name: { ...name, type: 'unrelated' } }],
				cursor: 'next',
				hasNextPage: true,
			})
			.mockResolvedValueOnce({
				dynamicFields: [{ $kind: 'DynamicObject', name }],
				cursor: null,
				hasNextPage: false,
			});
		client.getDynamicObjectField.mockResolvedValue({
			object: {
				type: ACCESSORY_TYPE,
				content: Accessory.serialize({ id: '0x2', name: 'baseball cap', type: 'hat' }).toBytes(),
			},
		});
		expect(await getSuiFrenAccessories('0x1')).toEqual(
			ACCESSORIES.filter((item) => item.name === 'baseball cap'),
		);
		expect(client.listDynamicFields).toHaveBeenCalledTimes(2);
		expect(client.listDynamicFields).toHaveBeenNthCalledWith(2, {
			parentId: '0x1',
			cursor: 'next',
			limit: 32,
		});
		expect(client.getDynamicObjectField).toHaveBeenCalledExactlyOnceWith({
			parentId: '0x1',
			name,
			include: { content: true },
		});
	});

	it('waits for each accessory lookup before starting the next one or advancing the cursor', async () => {
		const first = Promise.withResolvers<Awaited<ReturnType<typeof client.getDynamicObjectField>>>();
		client.listDynamicFields
			.mockResolvedValueOnce({
				dynamicFields: [1, 2].map((value) => ({
					name: { type: ACCESSORIES_KEY_TYPE, bcs: new Uint8Array([value]) },
				})),
				cursor: 'next',
				hasNextPage: true,
			})
			.mockResolvedValueOnce({ dynamicFields: [], cursor: null, hasNextPage: false });
		client.getDynamicObjectField.mockReturnValueOnce(first.promise).mockResolvedValueOnce({
			object: {
				type: ACCESSORY_TYPE,
				content: Accessory.serialize({
					id: '0x3',
					name: '8 bit glasses',
					type: 'glasses',
				}).toBytes(),
			},
		});

		const result = getSuiFrenAccessories('0x1');
		await vi.waitFor(() => {
			expect(client.getDynamicObjectField).toHaveBeenCalledTimes(1);
		});
		expect(client.listDynamicFields).toHaveBeenCalledTimes(1);
		first.resolve({
			object: {
				type: ACCESSORY_TYPE,
				content: Accessory.serialize({ id: '0x2', name: 'baseball cap', type: 'hat' }).toBytes(),
			},
		});

		expect((await result).map((accessory) => accessory.name)).toEqual([
			'baseball cap',
			'8 bit glasses',
		]);
		expect(client.listDynamicFields).toHaveBeenNthCalledWith(2, {
			parentId: '0x1',
			cursor: 'next',
			limit: 32,
		});
	});

	it('skips an accessory removed after listing and reads the remaining accessories', async () => {
		const fields = [1, 2].map((id) => ({
			name: { type: ACCESSORIES_KEY_TYPE, bcs: new Uint8Array([id]) },
		}));
		client.listDynamicFields.mockResolvedValue({
			dynamicFields: fields,
			cursor: null,
			hasNextPage: false,
		});
		client.getDynamicObjectField
			.mockRejectedValueOnce(new ObjectError('NOT_FOUND', 'missing', { reason: 'notFound' }))
			.mockResolvedValueOnce({
				object: {
					type: ACCESSORY_TYPE,
					content: Accessory.serialize({ id: '0x2', name: 'baseball cap', type: 'hat' }).toBytes(),
				},
			});
		expect((await getSuiFrenAccessories('0x1')).map((accessory) => accessory.name)).toEqual([
			'baseball cap',
		]);
	});

	it('accepts a terminal eighth page even when it carries a cursor', async () => {
		mockEightPages(false);
		await expect(getSuiFrenAccessories('0x1')).resolves.toEqual([]);
		expect(client.listDynamicFields).toHaveBeenCalledTimes(8);
	});

	it('fails an incomplete scan after the eighth page', async () => {
		mockEightPages(true);
		await expect(getSuiFrenAccessories('0x1')).rejects.toThrow(
			'Equipped accessory page limit exceeded',
		);
		expect(client.listDynamicFields).toHaveBeenCalledTimes(8);
	});

	it.each([[null], [''], ['first']])('rejects unusable continuation cursor %s', async (cursor) => {
		client.listDynamicFields
			.mockResolvedValueOnce({ dynamicFields: [], cursor: 'first', hasNextPage: true })
			.mockResolvedValueOnce({ dynamicFields: [], cursor: 'second', hasNextPage: true })
			.mockResolvedValueOnce({ dynamicFields: [], cursor, hasNextPage: true });

		await expect(getSuiFrenAccessories('0x1')).rejects.toThrow(
			'Invalid equipped accessory pagination cursor',
		);
		expect(client.listDynamicFields).toHaveBeenCalledTimes(3);
	});

	it('bounds matching accessory lookups across pages, including unknown accessories', async () => {
		const name = { type: ACCESSORIES_KEY_TYPE, bcs: new Uint8Array([1]) };
		client.listDynamicFields
			.mockResolvedValueOnce({
				dynamicFields: Array.from({ length: 32 }, () => ({ name })),
				cursor: 'next',
				hasNextPage: true,
			})
			.mockResolvedValueOnce({ dynamicFields: [{ name }], cursor: null, hasNextPage: false });
		client.getDynamicObjectField.mockResolvedValue({
			object: {
				type: ACCESSORY_TYPE,
				content: Accessory.serialize({ id: '0x2', name: 'unknown', type: 'hat' }).toBytes(),
			},
		});

		await expect(getSuiFrenAccessories('0x1')).rejects.toThrow(
			'Equipped accessory lookup limit exceeded',
		);
		expect(client.getDynamicObjectField).toHaveBeenCalledTimes(32);
	});

	it('rejects oversized upstream pages before looking up accessories', async () => {
		const name = { type: ACCESSORIES_KEY_TYPE, bcs: new Uint8Array([1]) };
		client.listDynamicFields.mockResolvedValueOnce({
			dynamicFields: Array.from({ length: 33 }, () => ({ name })),
			cursor: null,
			hasNextPage: false,
		});

		await expect(getSuiFrenAccessories('0x1')).rejects.toThrow(
			'Equipped accessory page exceeds the requested size',
		);
		expect(client.getDynamicObjectField).not.toHaveBeenCalled();
	});
});
