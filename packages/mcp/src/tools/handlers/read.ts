// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import {
	createSugarClient,
	type ListNftsResult,
	type ReadGameMetadataResult,
	resolveOwnerAddress,
	toJsonValue,
	type ToolTextResult,
} from '../../runtime/index.js';
import { formatBaseUnitAmount } from '../../utils/index.js';
import { optionalOptions } from '../../utils/options.js';
import { requireGame, requireString } from '../../utils/validation.js';
import type { ListNftsInput, ReadGameMetadataInput } from '../schemas/index.js';
import {
	asTextResponse,
	coinMetadataForAmount,
	formatGameParameters,
	GAME_LABELS,
	getConfigInput,
	getSugarPackageId,
	supportedFeatures,
	supportedGames,
} from './shared.js';

export async function readGameMetadataTool(
	input: Partial<ReadGameMetadataInput> = {},
): Promise<ToolTextResult> {
	const game = requireGame(input.game);
	const { client, config } = createSugarClient(getConfigInput(input));
	const coin = coinMetadataForAmount({ config, coinType: input.coinType });
	const ignoreCache = input.ignoreCache ?? true;
	const parameters = await client.sugar.getGameParameters({
		game,
		coinType: coin.coinType,
		ignoreCache,
	});

	return asTextResponse({
		network: config.network,
		config,
		supportedGames: supportedGames(),
		supportedFeatures: supportedFeatures(),
		game: {
			id: game,
			label: GAME_LABELS[game],
			packageId: getSugarPackageId({ config, pkg: game }),
			coinType: coin.coinType,
			parameters:
				toJsonValue(formatGameParameters({ parameters, decimals: coin.decimals })) ?? null,
			ignoreCache,
			notes: [
				'Parameters are loaded for the requested coin type from the on-chain game settings objects through client.sugar.getGameParameters().',
				ignoreCache
					? 'SDK parameter cache was ignored for this read.'
					: 'SDK parameter cache was allowed for this read.',
			],
		},
	} satisfies ReadGameMetadataResult);
}

export async function listNftsTool(input: Partial<ListNftsInput> = {}): Promise<ToolTextResult> {
	const bundle = createSugarClient(getConfigInput(input));
	const owner = await resolveOwnerAddress({
		owner: requireString({ value: input.owner, fieldName: 'owner' }),
		bundle,
	});
	const { client, config } = bundle;
	const nftV1PackageId = getSugarPackageId({ config, pkg: 'nftV1' });
	const nftType = client.sugar.bcs.NftV1.typeTag({
		package: nftV1PackageId,
	});
	const factory = await client.core.getObject({
		objectId: config.sdk.objectIds.nftV1Factory,
		include: { content: true },
	});
	const catalog = client.sugar.bcs.NftV1Factory.parse(factory.object.content);
	const ownedNfts = [] as ListNftsResult['ownedNfts'];
	const seenCursors = new Set<string>();
	let cursor: string | null | undefined;

	while (true) {
		// oxlint-disable-next-line no-await-in-loop -- Each page needs the cursor returned by the previous page.
		const page = await client.core.listOwnedObjects({
			owner,
			type: nftType,
			...optionalOptions({ cursor }),
			include: { content: true },
		});
		for (const object of page.objects) {
			const nft = client.sugar.bcs.NftV1.parse(object.content);
			ownedNfts.push({
				id: nft.id,
				specId: nft.spec_id,
				name: nft.name,
				description: nft.description,
				url: nft.url.url,
				imageUrl: nft.image_url.url,
			});
		}
		if (!page.hasNextPage) {
			break;
		}
		cursor = page.cursor;
		if (cursor == null || cursor === '' || seenCursors.has(cursor)) {
			throw new Error(
				'The provider returned a missing or repeated NFT cursor. Retry the NFT list.',
			);
		}
		seenCursors.add(cursor);
	}

	return asTextResponse({
		network: config.network,
		config,
		owner,
		nftType,
		nftCatalog: catalog.specs.contents.map(({ value }) => ({
			id: value.id,
			name: value.name,
			description: value.description,
			url: value.url.url,
			supply: value.supply,
			available: value.available,
			price: value.price,
			priceDisplay: formatBaseUnitAmount({ value: value.price }),
		})),
		ownedNfts,
	} satisfies ListNftsResult);
}
