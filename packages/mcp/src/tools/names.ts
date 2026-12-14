// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Game } from '@sugarcasino/sdk/games';

export const TOOL_NAMES = {
	setupSessionWallet: 'setup_session_wallet',
	fundSessionWallet: 'fund_session_wallet',
	getSessionWallet: 'get_session_wallet',
	openPlaySession: 'open_play_session',
	getPlaySession: 'get_play_session',
	endPlaySession: 'end_play_session',
	pausePlaySession: 'pause_play_session',
	resumePlaySession: 'resume_play_session',
	closePlaySession: 'close_play_session',
	sugarLogin: 'sugar_login',
	sugarLogout: 'sugar_logout',
	getConnectionStatus: 'get_connection_status',
	getExecutionStatus: 'get_execution_status',
	getWalletBalances: 'get_wallet_balances',
	listWalletCoins: 'list_wallet_coins',
	readConfig: 'read_config',
	readGameMetadata: 'read_game_metadata',
	listNfts: 'list_nfts',
	getReferralCommission: 'get_referral_commission',
	getReferralLevelUpUsdRewards: 'get_referral_level_up_usd_rewards',
	buildReferralCommissionClaimTransaction: 'build_referral_commission_claim_transaction',
	buildReferralLevelUpUsdRewardsClaimTransaction:
		'build_referral_level_up_usd_rewards_claim_transaction',
	buildNftV1MintTransaction: 'build_nft_v1_mint_transaction',
	buildSweetHouseDepositTransaction: 'build_sweethouse_deposit_transaction',
	buildSweetHouseRedeemRequestTransaction: 'build_sweethouse_redeem_request_transaction',
	buildSweetHouseClaimOwnRedeemRequestAfterDelayTransaction:
		'build_sweethouse_claim_own_redeem_request_after_delay_transaction',
	buildCoinflipTransaction: 'build_coinflip_transaction',
	buildLimboTransaction: 'build_limbo_transaction',
	buildKenoTransaction: 'build_keno_transaction',
	buildPlinkoTransaction: 'build_plinko_transaction',
	buildWheelTransaction: 'build_wheel_transaction',
	buildRangeTransaction: 'build_range_transaction',
	buildSoccerTransaction: 'build_soccer_transaction',
	buildPvpCoinflipCreateTransaction: 'build_pvp_coinflip_create_transaction',
	buildPvpCoinflipJoinTransaction: 'build_pvp_coinflip_join_transaction',
	buildPvpCoinflipCancelTransaction: 'build_pvp_coinflip_cancel_transaction',
} as const;

export const GAME_LABELS = {
	coinflip: 'Coinflip',
	keno: 'Keno',
	limbo: 'Limbo',
	plinko: 'Plinko',
	range: 'Range',
	soccer: 'Soccer',
	wheel: 'Wheel',
	'pvp-coinflip': 'PvP Coinflip',
} as const satisfies Record<Game, string>;
