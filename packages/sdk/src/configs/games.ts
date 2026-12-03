// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { BcsType } from '@mysten/bcs';
import { bcs } from '@mysten/sui/bcs';
import {
	Parameters as CoinflipParameters,
	CoinFlipSettingsKey,
} from '../contracts/coinflip/coinflip.js';
import { Float } from '../contracts/core/float.js';
import { Parameters as KenoParameters, KenoSettingsKey } from '../contracts/keno/keno.js';
import { Parameters as LimboParameters, LimboSettingsKey } from '../contracts/limbo/limbo.js';
import { Parameters as PlinkoParameters, PlinkoSettingsKey } from '../contracts/plinko/plinko.js';
import {
	Parameters as PvPCoinflipParameters,
	PvpCoinflipSettingsKey,
} from '../contracts/pvp-coinflip/pvp_coinflip.js';
import { Parameters as RangeParameters, RangeSettingsKey } from '../contracts/range/range.js';
import { Parameters as SoccerParameters, SoccerSettingsKey } from '../contracts/soccer/soccer.js';
import type { MoveStruct } from '../contracts/utils/index.js';
import { Parameters as WheelParameters, WheelSettingsKey } from '../contracts/wheel/wheel.js';
import type { GameDetailsSchema, GameDetailValueType } from '../types/game-details.type.js';
import type { Game } from '../types/game.type.js';
import type { SugarPackage } from '../types/sugar-config.type.js';

/** Per-game settings key and `Parameters<T>` struct stored under SweetHouse. */
export const GAME_SETTINGS = {
	coinflip: {
		packageId: 'coinflip',
		settingsKey: CoinFlipSettingsKey,
		parameters: CoinflipParameters,
	},
	keno: {
		packageId: 'keno',
		settingsKey: KenoSettingsKey,
		parameters: KenoParameters,
	},
	limbo: {
		packageId: 'limbo',
		settingsKey: LimboSettingsKey,
		parameters: LimboParameters,
	},
	plinko: {
		packageId: 'plinko',
		settingsKey: PlinkoSettingsKey,
		parameters: PlinkoParameters,
	},
	'pvp-coinflip': {
		packageId: 'pvpCoinflip',
		settingsKey: PvpCoinflipSettingsKey,
		parameters: PvPCoinflipParameters,
	},
	range: {
		packageId: 'range',
		settingsKey: RangeSettingsKey,
		parameters: RangeParameters,
	},
	soccer: {
		packageId: 'soccer',
		settingsKey: SoccerSettingsKey,
		parameters: SoccerParameters,
	},
	wheel: {
		packageId: 'wheel',
		settingsKey: WheelSettingsKey,
		parameters: WheelParameters,
	},
} as const satisfies Record<
	Game,
	{ packageId: SugarPackage; settingsKey: MoveStruct<any>; parameters: MoveStruct<any> }
>;

/** BCS decoders for each `BetResultEvent` game detail value type. */
export const GAME_DETAIL_BCS = {
	u8: bcs.U8,
	u16: bcs.U16,
	u32: bcs.U32,
	u64: bcs.U64,
	u128: bcs.U128,
	bool: bcs.Bool,
	float: Float,
	string: bcs.String,
	address: bcs.Address,
} as const satisfies Record<GameDetailValueType, BcsType<any>>;

const COINFLIP_GAME_DETAILS_SCHEMA = {
	player_bet: 'string',
	coin_outcome: 'string',
} satisfies GameDetailsSchema;

const KENO_GAME_DETAILS_SCHEMA = {
	keno_config: 'u8',
	board_size: 'u8',
	draw_count: 'u8',
	picks: 'vector<u8>',
	drawn_numbers: 'vector<u8>',
	hit_count: 'u8',
	multiplier: 'float',
	payout_amount: 'u64',
	actual_rtp: 'float',
} satisfies GameDetailsSchema;

const PVP_COINFLIP_GAME_DETAILS_SCHEMA = {
	pvp_result: 'string',
} satisfies GameDetailsSchema;

const LIMBO_GAME_DETAILS_SCHEMA = {
	payout_amount: 'u64',
	win: 'bool',
	roll_multiplier: 'float',
	payout_multiplier: 'float',
	target_multiplier: 'float',
	actual_rtp: 'float',
} satisfies GameDetailsSchema;

const RANGE_GAME_DETAILS_SCHEMA = {
	roll_value: 'u64',
	win: 'bool',
	payout_amount: 'u64',
	payout_multiplier: 'float',
	left_point: 'u64',
	right_point: 'u64',
	zone_size: 'u64',
	winning_zone_size: 'u64',
	is_out_range: 'bool',
	bet_threshold: 'u64',
	roll_under: 'bool',
	range_mode: 'u8',
	win_probability: 'float',
	win_multiplier: 'float',
	actual_rtp: 'float',
} satisfies GameDetailsSchema;

const PLINKO_GAME_DETAILS_SCHEMA = {
	slot_index: 'u8',
	multiplier: 'float',
	payout_amount: 'u64',
	plinko_config: 'u8',
} satisfies GameDetailsSchema;

const WHEEL_GAME_DETAILS_SCHEMA = {
	case_index: 'u8',
	multiplier: 'float',
	payout_amount: 'u64',
	wheel_config: 'u8',
	spin_value: 'u64',
} satisfies GameDetailsSchema;

const SOCCER_GAME_DETAILS_SCHEMA = {
	soccer_config: 'u8',
	outcome_code: 'u16',
	country_id: 'u16',
	shot_zone_id: 'u8',
	is_goal: 'bool',
	multiplier: 'float',
	payout_amount: 'u64',
	draw_value: 'u64',
} satisfies GameDetailsSchema;

export const GAME_DETAILS_SCHEMAS = {
	coinflip: COINFLIP_GAME_DETAILS_SCHEMA,
	keno: KENO_GAME_DETAILS_SCHEMA,
	limbo: LIMBO_GAME_DETAILS_SCHEMA,
	plinko: PLINKO_GAME_DETAILS_SCHEMA,
	'pvp-coinflip': PVP_COINFLIP_GAME_DETAILS_SCHEMA,
	range: RANGE_GAME_DETAILS_SCHEMA,
	soccer: SOCCER_GAME_DETAILS_SCHEMA,
	wheel: WHEEL_GAME_DETAILS_SCHEMA,
} satisfies Record<Game, GameDetailsSchema>;
