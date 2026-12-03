// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { STATIC_ACCESSORIES } from '../../constants/accessories.js';
import { VIP_CROWN_ACCESSORY_NAMES } from '../../constants/vip-crowns.js';
import type { AccessoryMetadata } from '../../types/accessory.type.js';
import { buildRunnerAccessories } from '../kits/runner-kit.js';
import { createVipCrownAccessory } from './vip-crown-accessory.js';

export const VIP_CROWN_ACCESSORIES = VIP_CROWN_ACCESSORY_NAMES.map((name) =>
	createVipCrownAccessory(name),
);

export const ACCESSORIES: Array<AccessoryMetadata> = [
	...buildRunnerAccessories(),
	...STATIC_ACCESSORIES,
	...VIP_CROWN_ACCESSORIES,
];
