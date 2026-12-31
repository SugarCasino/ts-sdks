// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

/**
 * Public client extension, configuration types, and network constants for Sugar on Sui.
 *
 * @module
 */

export * from './client.js';
export { SUGAR_COINS } from './types/sugar-config.type.js';
export { SUPPORTED_SUI_NETWORKS } from './types/network.type.js';
export type {
	ClaimOwnSweetHouseRedeemRequestAfterDelayOptions,
	ClaimReferralCommissionOptions,
	ClaimReferralLevelUpUsdRewardsOptions,
	DepositSweetHouseOptions,
	MintNftV1Options,
	RedeemSweetHouseRequestOptions,
	SugarCoin,
	SugarConfig,
	SugarConfigOverrides,
	SugarExtensionOptions,
	SugarNetwork,
	SugarPackage,
} from './types/index.js';
