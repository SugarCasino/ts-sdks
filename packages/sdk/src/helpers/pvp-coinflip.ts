// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { InferBcsType } from '@mysten/bcs';
import type { SuiClientTypes } from '@mysten/sui/client';
import { Game as PvPCoinflipGame } from '../contracts/pvp-coinflip/pvp_coinflip.js';
import type { WithClient } from '../types/index.js';
import { parseCoinType } from '../utils/type-tag.js';
import { optionalOptions } from './options.js';

export type PvPCoinflipGameWithCoinType = InferBcsType<typeof PvPCoinflipGame> & {
	coin_type: string;
};

type PvPCoinflipGameObject = { content?: Uint8Array | null | undefined; type: string } | Error;

/** Reads one page of registry game objects, inline when possible and in bulk otherwise. */
export async function listPvPCoinflipGameObjects({
	client,
	...options
}: WithClient<SuiClientTypes.ListDynamicFieldsOptions>): Promise<{
	objects: Array<PvPCoinflipGameObject>;
	cursor: string | null;
	hasNextPage: boolean;
}> {
	try {
		const { dynamicFields, cursor, hasNextPage } = await client.core.listDynamicFields({
			...options,
			include: { value: true },
		});
		const objects = dynamicFields.flatMap((field) =>
			field.$kind === 'DynamicObject' ? [{ content: field.value.bcs, type: field.value.type }] : [],
		);
		return { objects, cursor, hasNextPage };
	} catch {
		// A single missing value can reject the SDK's entire page.
		options.signal?.throwIfAborted();
	}

	const { dynamicFields, cursor, hasNextPage } = await client.core.listDynamicFields({
		...options,
		include: { value: false },
	});
	const objectIds = dynamicFields.flatMap(({ childId }) => (childId == null ? [] : [childId]));
	if (objectIds.length === 0) {
		return { objects: [], cursor, hasNextPage };
	}

	const { objects } = await client.core.getObjects({
		objectIds,
		...optionalOptions({ signal: options.signal }),
		include: { content: true },
	});
	return { objects, cursor, hasNextPage };
}

/** Parses game objects, skipping failures unless `throwOnError` is set. */
export function parsePvPCoinflipGames({
	objects,
	throwOnError,
}: {
	objects: ReadonlyArray<PvPCoinflipGameObject>;
	throwOnError: boolean;
}): Array<PvPCoinflipGameWithCoinType> {
	return objects.flatMap((object) => {
		try {
			if (object instanceof Error) {
				throw object;
			}

			if (object.content == null) {
				throw new Error('Unable to resolve PvP Coinflip game from retrieved object');
			}

			return [
				{
					...PvPCoinflipGame.parse(object.content),
					coin_type: parseCoinType(object.type),
				},
			];
		} catch (error) {
			if (throwOnError) {
				throw error instanceof Error ? error : new Error(String(error));
			}
			return [];
		}
	});
}
