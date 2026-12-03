// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export const VIP_CROWN_ACCESSORY_NAMES = [
	'bronze-1',
	'bronze-2',
	'bronze-3',
	'silver-1',
	'silver-2',
	'silver-3',
	'gold-1',
	'gold-2',
	'gold-3',
	'platinum-1',
	'platinum-2',
	'platinum-3',
	'diamond-1',
	'diamond-2',
	'diamond-3',
	'master-1',
	'master-2',
	'legend',
] as const;

export type VipCrownAccessoryName = (typeof VIP_CROWN_ACCESSORY_NAMES)[number];
