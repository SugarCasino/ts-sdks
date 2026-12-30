// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { BcsType } from '@mysten/bcs';
import { bcs } from '@mysten/sui/bcs';
import { Float } from '../contracts/core/float.js';
import type { GameDetailValueType } from '../types/game-details-schema.type.js';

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
