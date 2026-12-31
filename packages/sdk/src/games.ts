// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

/**
 * Game identifiers, per-game settings and transaction option types for standard and PvP Sugar
 * games.
 *
 * @module
 */

export { GAME_SETTINGS } from './configs/games.js';
export { COIN_SIDES, GAMES, PVP_COINFLIP_ACTIONS } from './types/game.type.js';
export type { PvPCoinflipGameWithCoinType } from './helpers/pvp-coinflip.js';
export type {
	CoinSide,
	CancelPvPCoinflipTransactionOptions,
	CoinflipTransactionOptions,
	KenoTransactionOptions,
	CreatePvPCoinflipTransactionOptions,
	JoinPvPCoinflipTransactionOptions,
	LimboTransactionOptions,
	PlinkoTransactionOptions,
	RangeTransactionOptions,
	SoccerTransactionOptions,
	WheelTransactionOptions,
	CreateGameBetOptions,
	EndPlaySessionOptions,
	FoundPlaySession,
	Game,
	GameParameters,
	GetGameParametersOptions,
	OpenPlaySessionOptions,
	PausePlaySessionOptions,
	PlaySessionAllowance,
	PlaySessionAllowanceStatus,
	PlaySessionAllowanceRef,
	PlaySessionBetOptions,
	PlaySessionCoinOptions,
	ResumePlaySessionOptions,
	RevokePlaySessionOptions,
	PvPCoinflipAction,
	PvPGame,
	StandardGame,
} from './types/index.js';
