// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { VIP_CROWN_ACCESSORY_NAMES } from '../../constants/vip-crowns.js';
import type { AccessoryViewport, SuiFrenAccessory } from '../../types/accessory.type.js';
import { VIP_CROWN_IMAGE_VIEWPORT } from './vip-crown-accessory.js';

export function getAccessoryViewport({
	renderOptions: { viewport },
	category,
	name,
}: SuiFrenAccessory): AccessoryViewport | undefined {
	if (viewport != null) {
		return viewport;
	}
	return category === 'crowns' && VIP_CROWN_ACCESSORY_NAMES.some((crown) => crown === name)
		? VIP_CROWN_IMAGE_VIEWPORT
		: undefined;
}
