// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { createSugarClient, getSugarPackageId, resolveOwnerAddress } from '../../runtime/index.js';
import { requireString } from '../../utils/validation.js';
import { assertHostedApprovalSupport } from '../../wallet/index.js';
import { type BuildNftV1MintTransactionInput, NFT_MINT_REQUIRED_FIELDS } from '../schemas/index.js';
import type { NftV1MintReadOnlyPlan, ToolTextResult } from '../types.js';
import {
	assertTrustedExecutionConfig,
	asTextResponse,
	finishTransaction,
	getConfigInput,
	getMode,
	readOnlyPlanBase,
} from './shared.js';

export async function buildNftV1MintTransactionTool(
	input: BuildNftV1MintTransactionInput = {},
): Promise<ToolTextResult> {
	const mode = getMode(input.mode);
	assertTrustedExecutionConfig({ mode, input });
	const bundle = createSugarClient(getConfigInput(input));
	const { config } = bundle;
	const nftV1PackageId = getSugarPackageId({ config, pkg: 'nftV1' });

	if (mode === 'read-only') {
		return asTextResponse({
			...readOnlyPlanBase({
				config,
				plan: {
					target: `${nftV1PackageId}::nft::mint_to_sender`,
					typeArguments: [],
					requiredInputs: [...NFT_MINT_REQUIRED_FIELDS],
					notes: [
						'Resolves the selected specification price from the configured NFT V1 factory when the transaction is built.',
						'Optional maxPrice caps the mint price in MIST and must be a nonnegative integer string.',
					],
				},
			}),
			nft: {
				packageId: nftV1PackageId,
				factoryId: config.sdk.objectIds.nftV1Factory,
			},
		} satisfies NftV1MintReadOnlyPlan);
	}

	if (mode === 'execute') {
		assertHostedApprovalSupport(bundle.config.network);
	}
	const owner = await resolveOwnerAddress({
		owner: requireString({ value: input.owner, fieldName: 'owner' }),
		bundle,
	});
	const specId = requireString({ value: input.specId, fieldName: 'specId' });
	const coin = bundle.config.sdk.coins.sui;
	const transaction = bundle.client.sugar.tx.nftV1.mint({
		owner,
		specId,
		gasBudget: input.gasBudget,
		useGasCoin: input.useGasCoin,
		maxPrice: input.maxPrice == null ? undefined : BigInt(input.maxPrice),
	});
	const context = {
		coinType: coin.coinType,
		coinDecimals: coin.decimals,
		gameInputs: { nftSpecId: specId },
	};
	return finishTransaction({ mode, transaction, bundle, context });
}
