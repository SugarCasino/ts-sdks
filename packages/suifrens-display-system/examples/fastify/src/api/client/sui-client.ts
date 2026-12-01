// Adapted by Sugar from the SuiFrens Display System by Mysten Labs.
// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0

import { ObjectError, type SuiClientTypes } from '@mysten/sui/client';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import {
	ACCESSORIES,
	type AccessoryMetadata,
} from '@sugarcasino/suifrens-display-system/accessories';
import type { SuiFrenSpecies } from '@sugarcasino/suifrens-display-system/attributes';
import { parseSuiFrenAttributes } from '../../utils/attribute-utils.js';
import {
	ACCESSORIES_KEY_TYPE,
	ACCESSORY_TYPE,
	BULLSHARK_TYPE,
	CAPY_TYPE,
	NETWORK,
	SUIFREN_TYPE,
} from '../lib/config.js';
import { Accessory, SuiFren } from '../lib/suifren-bcs.js';

const ACCESSORY_PAGE_SIZE = 32;
const MAX_ACCESSORY_PAGES = 8;
const MAX_ACCESSORY_LOOKUPS = 32;

export const suiClient = new SuiGrpcClient({
	network: NETWORK,
	baseUrl: `https://fullnode.${NETWORK}.sui.io:443`,
});

export function isMissingObject(error: unknown): boolean {
	return (
		error instanceof ObjectError && (error.reason === 'deleted' || error.reason === 'notFound')
	);
}

export async function getSuiFrenAttributesAndAccessories(suiFrenId: string) {
	const { object } = await suiClient.getObject({
		objectId: suiFrenId,
		include: { content: true },
	});
	const species = getSuiFrenSpeciesFromObjectType(object.type);
	if (!species) {
		throw new Error(`Failed to parse object data returned for SuiFren ${suiFrenId}`);
	}
	const { attributes } = SuiFren.parse(object.content);
	return {
		attributes: parseSuiFrenAttributes(species, attributes),
		equippedAccessories: await getSuiFrenAccessories(suiFrenId),
	};
}

export async function getSuiFrenAccessories(suiFrenId: string) {
	const equipped: Array<AccessoryMetadata> = [];
	const seenCursors = new Set<string>();
	let lookups = 0;
	let cursor: string | null = null;
	for (let pageIndex = 0; pageIndex < MAX_ACCESSORY_PAGES; pageIndex++) {
		// oxlint-disable-next-line no-await-in-loop -- Each page needs the cursor returned by the previous page.
		const page: SuiClientTypes.ListDynamicFieldsResponse = await suiClient.listDynamicFields({
			parentId: suiFrenId,
			cursor,
			limit: ACCESSORY_PAGE_SIZE,
		});
		if (page.dynamicFields.length > ACCESSORY_PAGE_SIZE) {
			throw new Error('Equipped accessory page exceeds the requested size');
		}
		for (const field of page.dynamicFields) {
			if (field.name.type !== ACCESSORIES_KEY_TYPE) {
				continue;
			}
			if (lookups >= MAX_ACCESSORY_LOOKUPS) {
				throw new Error('Equipped accessory lookup limit exceeded');
			}
			lookups++;
			// oxlint-disable-next-line no-await-in-loop -- Keep only one accessory RPC request in flight at a time.
			const result = await suiClient
				.getDynamicObjectField({
					parentId: suiFrenId,
					name: field.name,
					include: { content: true },
				})
				.catch((error: unknown) => {
					if (isMissingObject(error)) {
						return null;
					}
					throw error;
				});
			if (result == null || result.object.type !== ACCESSORY_TYPE) {
				continue;
			}
			const { name } = Accessory.parse(result.object.content);
			const accessory = ACCESSORIES.find((item) => item.name === name);
			if (accessory) {
				equipped.push(accessory);
			}
		}
		if (!page.hasNextPage) {
			return equipped;
		}
		const nextCursor = page.cursor;
		if (nextCursor == null || nextCursor === '' || seenCursors.has(nextCursor)) {
			throw new Error('Invalid equipped accessory pagination cursor');
		}
		seenCursors.add(nextCursor);
		cursor = nextCursor;
	}
	throw new Error('Equipped accessory page limit exceeded');
}

export function getSuiFrenSpeciesFromObjectType(
	suiFrenObjectType: string,
): SuiFrenSpecies | undefined {
	if (suiFrenObjectType === `${SUIFREN_TYPE}<${CAPY_TYPE}>`) {
		return 'capy';
	} else if (suiFrenObjectType === `${SUIFREN_TYPE}<${BULLSHARK_TYPE}>`) {
		return 'bullshark';
	}
	return undefined;
}
