// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export type Game = (typeof GAMES)[number];

export type StandardGame = Exclude<Game, PvPGame>;
export type PvPGame = Extract<Game, `pvp-${string}`>;

export type CoinSide = (typeof COIN_SIDES)[number];
export type PvPCoinflipAction = (typeof PVP_COINFLIP_ACTIONS)[number];

export type GameEvent = (typeof GAME_EVENTS)[number];

/**
 * A supported Sugar game event.
 *
 * Standard games emit only `BetResultEvent`, while PvP game modules can emit every event in
 * `GAME_EVENTS`.
 */
export type SugarGameEvent =
	| {
			game: StandardGame;
			event: 'BetResultEvent';
	  }
	| {
			game: PvPGame;
			event: GameEvent;
	  };

export type GameDetailValueType =
	| 'u8'
	| 'u16'
	| 'u32'
	| 'u64'
	| 'u128'
	| 'bool'
	| 'float'
	| 'string'
	| 'address';

export type GameDetailVectorValueType = `vector<${GameDetailValueType}>`;
export type GameDetailSchemaValueType = GameDetailValueType | GameDetailVectorValueType;
export type GameDetailsSchema = Record<string, GameDetailSchemaValueType>;

export const GAMES = [
	'coinflip',
	'keno',
	'limbo',
	'plinko',
	'pvp-coinflip',
	'range',
	'soccer',
	'wheel',
] as const;

export const GAME_EVENTS = [
	'BetResultEvent',
	'GameCreatedEvent',
	'GameResolvedEvent',
	'GameCancelledEvent',
] as const;

export const COIN_SIDES = ['heads', 'tails'] as const;
export const PVP_COINFLIP_ACTIONS = ['create', 'join', 'cancel'] as const;
