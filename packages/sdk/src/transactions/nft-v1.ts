// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction, TransactionArgument } from '@mysten/sui/transactions';
import { normalizeSuiAddress } from '@mysten/sui/utils';
import { Factory, mintToSender } from '../contracts/nft-v1/nft.js';
import type { MintNftV1Options, WithClient, WithConfig } from '../types/index.js';
import { createBaseTransaction, spendingLimitedCoin } from './shared.js';

function buildMintNftV1PaymentCoin({
	client,
	config,
	specId,
	maxPrice,
	useGasCoin,
}: WithClient<
	WithConfig<Pick<MintNftV1Options, 'specId' | 'useGasCoin' | 'maxPrice'>>
>): TransactionArgument {
	return async (tx) => {
		const { json: factory } = await Factory.get({
			client,
			objectId: config.objectIds.nftV1Factory,
		});
		const normalizedSpecId = normalizeSuiAddress(specId);
		const spec = factory.specs.contents.find(
			({ value }) => normalizeSuiAddress(value.id) === normalizedSpecId,
		)?.value;

		if (!spec) {
			throw new RangeError(`NFT V1 specification not found: ${specId}`);
		}

		return spendingLimitedCoin({
			tx,
			type: config.coins.sui.coinType,
			amount: BigInt(spec.price),
			maximum: maxPrice,
			useGasCoin,
		});
	};
}

export function buildMintNftV1Transaction(
	options: WithClient<WithConfig<MintNftV1Options>>,
): Transaction {
	const { config, specId } = options;
	const tx = createBaseTransaction(options);

	tx.add(
		mintToSender({
			package: config.packageIds.nftV1,
			arguments: [
				config.objectIds.nftV1Factory,
				config.objectIds.sweetHouse,
				specId,
				buildMintNftV1PaymentCoin(options),
			],
		}),
	);

	return tx;
}
