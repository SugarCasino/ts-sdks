// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { optionalOptions } from '@sugarcasino/sdk/utils';
import { coinMetadataForAmount } from '../../runtime/coins.js';
import { createSugarClient, getSugarPackageId, resolveOwnerAddress } from '../../runtime/index.js';
import { formatBaseUnitAmount, isAmountFieldName, isRecord } from '../../utils/index.js';
import { toJsonValue } from '../../utils/json.js';
import { onChainText } from '../../utils/text.js';
import { requireGame, requireNextCursor, requireString } from '../../utils/validation.js';
import { GAME_LABELS } from '../names.js';
import type { ListNftsInput, ReadGameMetadataInput } from '../schemas/index.js';
import type { ListNftsResult, ReadGameMetadataResult, ToolTextResult } from '../types.js';
import { supportedFeatures, supportedGames } from './config.js';
import { asTextResponse, getConfigInput } from './shared.js';

// NFT text is returned to the model, so it is kept single-purpose and bounded.
const MAX_NFT_NAME_LENGTH = 100;
const MAX_NFT_DESCRIPTION_LENGTH = 1000;
const MAX_NFT_URL_LENGTH = 2048;

function formatGameParameterValue({
	key,
	value,
	decimals,
}: {
	key: string;
	value: unknown;
	decimals: number;
}): unknown {
	if (Array.isArray(value)) {
		return value.map((item) => formatGameParameterValue({ key, value: item, decimals }));
	}
	if (isRecord(value)) {
		return formatGameParameters({
			parameters: value,
			decimals,
		});
	}
	return isAmountFieldName(key) &&
		(typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint')
		? {
				raw: String(value),
				display: formatBaseUnitAmount({ value, decimals }),
			}
		: value;
}

function formatGameParameters({
	parameters,
	decimals,
}: {
	parameters: Record<string, unknown>;
	decimals: number;
}): Record<string, unknown> {
	const formatted: Record<string, ReturnType<typeof formatGameParameterValue>> = {};
	for (const key of Object.keys(parameters)) {
		formatted[key] = formatGameParameterValue({ key, value: parameters[key], decimals });
	}
	return formatted;
}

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
				name: onChainText({ value: nft.name, maxLength: MAX_NFT_NAME_LENGTH }),
				description: onChainText({ value: nft.description, maxLength: MAX_NFT_DESCRIPTION_LENGTH }),
				url: onChainText({ value: nft.url.url, maxLength: MAX_NFT_URL_LENGTH }),
				imageUrl: onChainText({ value: nft.image_url.url, maxLength: MAX_NFT_URL_LENGTH }),
			});
		}
		if (!page.hasNextPage) {
			break;
		}
		cursor = requireNextCursor({
			cursor: page.cursor,
			seenCursors,
			errorMessage: 'The provider returned a missing or repeated NFT cursor. Retry the NFT list.',
		});
	}

	return asTextResponse({
		network: config.network,
		config,
		owner,
		nftType,
		nftCatalog: catalog.specs.contents.map(({ value }) => ({
			id: value.id,
			name: onChainText({ value: value.name, maxLength: MAX_NFT_NAME_LENGTH }),
			description: onChainText({ value: value.description, maxLength: MAX_NFT_DESCRIPTION_LENGTH }),
			url: onChainText({ value: value.url.url, maxLength: MAX_NFT_URL_LENGTH }),
			supply: value.supply,
			available: value.available,
			price: value.price,
			priceDisplay: formatBaseUnitAmount({ value: value.price }),
		})),
		ownedNfts,
	} satisfies ListNftsResult);
}
