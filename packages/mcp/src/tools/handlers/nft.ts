// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import {
	buildTransactionResult,
	createSugarClient,
	type NftV1MintReadOnlyPlan,
	resolveOwnerAddress,
	type ToolTextResult,
} from '../../runtime/index.js';
import { requireString } from '../../utils/validation.js';
import { assertHostedApprovalSupport } from '../../wallet/index.js';
import type { BuildNftV1MintTransactionInput } from '../schemas/index.js';
import {
	assertTrustedExecutionConfig,
	asTextResponse,
	getConfigInput,
	getMode,
	getSugarPackageId,
	requestBrowserExecution,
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
			mode,
			network: config.network,
			config,
			plan: {
				target: `${nftV1PackageId}::nft::mint_to_sender`,
				typeArguments: [],
				requiredInputs: ['owner', 'specId'],
				notes: [
					'Resolves the selected specification price from the configured NFT V1 factory when the transaction is built.',
					'Optional maxPrice caps the mint price in MIST and must be a nonnegative integer string.',
				],
			},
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

	const built = await buildTransactionResult({
		mode: mode === 'execute' ? 'build' : mode,
		transaction,
		config: bundle.config,
		client: bundle.client,
		context,
	});
	if (mode !== 'execute') {
		return asTextResponse(built);
	}

	return requestBrowserExecution(built);
}
