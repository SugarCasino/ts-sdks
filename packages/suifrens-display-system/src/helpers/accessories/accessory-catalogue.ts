// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { STATIC_ACCESSORIES } from '../../constants/accessories.js';
import { VIP_CROWN_ACCESSORIES } from '../../constants/vip-crowns.js';
import type { AccessoryMetadata } from '../../types/accessory.type.js';
import { buildRunnerAccessories } from '../kits/runner-kit.js';

export const ACCESSORIES: Array<AccessoryMetadata> = [
	...buildRunnerAccessories(),
	...STATIC_ACCESSORIES,
	...VIP_CROWN_ACCESSORIES,
];
