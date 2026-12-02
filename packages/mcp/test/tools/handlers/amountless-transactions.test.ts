// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizeStructTag } from '@mysten/sui/utils';
import { describe, expect, it, vi } from 'vitest';
import { clearSugarEventPackages } from '../../../src/runtime/dry-run.js';
import * as runtime from '../../../src/runtime/index.js';
import {
	buildPvpCoinflipCancelTransactionTool,
	buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionTool,
} from '../../../src/tools/handlers/index.js';
import { mockOfflineBuild } from '../../offline-build.js';
import { getBuildResult, getReadOnlyPlan } from '../../result-assertions.js';

const coinType = '0x5::token::THIRD';
const canonicalType = normalizeStructTag(coinType);
const objectId = '0x' + 'b'.repeat(64);
const input = { owner: '0xa', coinType };

describe.each([
	['PvP cancellation', buildPvpCoinflipCancelTransactionTool, { gameId: objectId }],
	[
		'delayed claim',
		buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionTool,
		{ requestId: objectId },
	],
] as const)('%s for an unconfigured coin', (_name, run, ids) => {
	it('plans with the requested type', async () => {
		const result = await run({ ...input, ...ids, mode: 'read-only' });
		expect(getReadOnlyPlan(result.structuredContent).plan.typeArguments).toEqual([canonicalType]);
	});
	it('builds with the requested type and the configured house', async () => {
		mockOfflineBuild();
		const result = await run({ ...input, ...ids, mode: 'build' });
		const { summary, config } = getBuildResult(result.structuredContent);
		expect(summary.coinType).toBe(canonicalType);
		expect(summary).not.toHaveProperty('coinDecimals');
		expect(summary.commands).toContainEqual(
			expect.objectContaining({ typeArguments: [canonicalType] }),
		);
		expect(summary.objectInputs).toContain(config.sdk.objectIds.sweetHouse);
	});

	it('simulates without requiring precision', async () => {
		const bundle = runtime.createSugarClient({});
		vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
		const core: {
			simulateTransaction: typeof bundle.client.core.simulateTransaction<{
				effects: true;
				events: true;
				balanceChanges: true;
			}>;
		} = bundle.client.core;
		// Event package verification fails closed and is retried on the next dry-run.
		clearSugarEventPackages();
		vi.spyOn(bundle.client.core.mvr, 'resolveType').mockRejectedValue(new Error('MVR offline'));
		const simulate = vi.mocked(vi.spyOn(core, 'simulateTransaction'), {
			partial: true,
			deep: true,
		});
		simulate.mockResolvedValue({
			$kind: 'Transaction',
			Transaction: {
				effects: { status: { success: true, error: null } },
				balanceChanges: [],
				events: [],
			},
		});
		const result = await run({ ...input, ...ids, mode: 'dry-run' });
		const { summary, errors } = getBuildResult(result.structuredContent);
		expect(summary.coinType).toBe(canonicalType);
		expect(summary).not.toHaveProperty('coinDecimals');
		expect(simulate).toHaveBeenCalledOnce();
		expect(errors).toEqual([
			expect.stringContaining('Could not verify the Sugar package') as unknown,
		]);
	});
});
