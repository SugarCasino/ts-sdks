// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { type Game, GAMES } from '@sugarcasino/sdk/games';
import { createSugarClient } from '../../runtime/index.js';
import { GAME_LABELS, TOOL_NAMES } from '../names.js';
import type { ReadConfigInput } from '../schemas/index.js';
import type { ReadConfigResult, ToolTextResult } from '../types.js';
import { asTextResponse, getConfigInput } from './shared.js';

const GAME_TO_TOOLS = {
	coinflip: [TOOL_NAMES.buildCoinflipTransaction],
	keno: [TOOL_NAMES.buildKenoTransaction],
	limbo: [TOOL_NAMES.buildLimboTransaction],
	plinko: [TOOL_NAMES.buildPlinkoTransaction],
	range: [TOOL_NAMES.buildRangeTransaction],
	soccer: [TOOL_NAMES.buildSoccerTransaction],
	wheel: [TOOL_NAMES.buildWheelTransaction],
	'pvp-coinflip': [
		TOOL_NAMES.buildPvpCoinflipCreateTransaction,
		TOOL_NAMES.buildPvpCoinflipJoinTransaction,
		TOOL_NAMES.buildPvpCoinflipCancelTransaction,
	],
} as const satisfies Record<Game, ReadonlyArray<string>>;

export function supportedGames(): ReadConfigResult['supportedGames'] {
	return GAMES.map((id) => ({
		id,
		label: GAME_LABELS[id],
		tools: [...GAME_TO_TOOLS[id]],
	}));
}

export function supportedFeatures(): ReadConfigResult['supportedFeatures'] {
	return [
		{
			id: 'nfts' as const,
			label: 'NFTs',
			tools: [TOOL_NAMES.listNfts, TOOL_NAMES.buildNftV1MintTransaction],
		},
		{
			id: 'referrals' as const,
			label: 'Referrals',
			tools: [
				TOOL_NAMES.getReferralCommission,
				TOOL_NAMES.getReferralLevelUpUsdRewards,
				TOOL_NAMES.buildReferralCommissionClaimTransaction,
				TOOL_NAMES.buildReferralLevelUpUsdRewardsClaimTransaction,
			],
		},
		{
			id: 'sweethouse' as const,
			label: 'SweetHouse',
			tools: [
				TOOL_NAMES.buildSweetHouseDepositTransaction,
				TOOL_NAMES.buildSweetHouseRedeemRequestTransaction,
				TOOL_NAMES.buildSweetHouseClaimOwnRedeemRequestAfterDelayTransaction,
			],
		},
	];
}

export function readConfigTool(input: ReadConfigInput = {}): Promise<ToolTextResult> {
	return Promise.try(() => {
		const { config } = createSugarClient(getConfigInput(input));
		return asTextResponse({
			network: config.network,
			config,
			supportedGames: supportedGames(),
			supportedFeatures: supportedFeatures(),
		} satisfies ReadConfigResult);
	});
}
