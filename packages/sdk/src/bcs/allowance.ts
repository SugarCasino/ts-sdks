// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs } from '@mysten/sui/bcs';

// Layouts of `0x2::allowance`, which the generated bindings do not cover.
const TypeNameStruct = bcs.struct('TypeName', { name: bcs.string() });

const RateLimitEnum = bcs.enum('RateLimit', {
	Windowed: bcs.struct('Windowed', {
		limit: bcs.u256(),
		spent: bcs.u256(),
		anchor_ms: bcs.option(bcs.u64()),
		index: bcs.u64(),
		window: bcs.enum('Window', { PeriodicMs: bcs.u64(), CalendarMonths: bcs.u8() }),
	}),
});

export const AllowanceStruct = bcs.struct('Allowance', {
	id: bcs.Address,
	settings: bcs.struct('Settings', {
		funder: bcs.Address,
		spender: bcs.option(bcs.Address),
		app: bcs.option(TypeNameStruct),
		lifetime_cap: bcs.option(bcs.u256()),
		start_timestamp_ms: bcs.option(bcs.u64()),
		expiration_timestamp_ms: bcs.option(bcs.u64()),
		rate_limit: bcs.option(RateLimitEnum),
		name: bcs.string(),
	}),
	current_spend: bcs.u256(),
});

export const AllowanceCapStruct = bcs.struct('AllowanceCap', {
	id: bcs.Address,
	allowance: bcs.Address,
});
