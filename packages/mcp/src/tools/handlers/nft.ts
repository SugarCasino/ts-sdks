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
import {
	assertHostedApprovalSupport,
	createExecutionBridge,
	resolveWebOrigin,
} from '../../wallet/index.js';
import type { BuildNftV1MintTransactionInput } from '../schemas/index.js';
import { asTextResponse, getConfigInput, getMode, getSugarPackageId } from './shared.js';

export async function buildNftV1MintTransactionTool(
	input: BuildNftV1MintTransactionInput = {},
): Promise<ToolTextResult> {
	const mode = getMode(input.mode);
	const { config } = createSugarClient(getConfigInput(input));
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

	const bundle = createSugarClient(getConfigInput(input));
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

	if (mode === 'execute') {
		const built = await buildTransactionResult({
			mode: 'build',
			transaction,
			config: bundle.config,
			client: bundle.client,
			context,
		});
		const execution = await createExecutionBridge({
			network: bundle.config.network,
			webOrigin: resolveWebOrigin({ network: bundle.config.network }),
			transactionBytesBase64: built.transactionBytesBase64 ?? '',
			summary: built.summary,
		});
		return asTextResponse({
			mode: 'execute',
			network: bundle.config.network,
			config: bundle.config,
			summary: built.summary,
			execution: { ...execution, status: 'pending' },
		});
	}

	return asTextResponse(
		await buildTransactionResult({
			mode,
			transaction,
			config: bundle.config,
			client: bundle.client,
			context,
		}),
	);
}
