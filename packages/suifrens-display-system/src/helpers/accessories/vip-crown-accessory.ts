// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SUIFREN_CANVAS_SIZE } from '../../constants/viewport.js';
import type { VipCrownAccessoryName } from '../../constants/vip-crowns.js';
import type { AccessoryMetadata, AccessoryPlacement } from '../../types/accessory.type.js';

const DEFAULT_PLACEMENT: AccessoryPlacement = {
	x: 0,
	y: 0,
	scale: 1,
	rotation: 0,
	originX: SUIFREN_CANVAS_SIZE / 2,
	originY: SUIFREN_CANVAS_SIZE / 2,
};

/** Builds the head accessory metadata shared by every VIP crown. */
export function createVipCrownAccessory(name: VipCrownAccessoryName): AccessoryMetadata {
	return {
		type: 'head',
		category: 'crowns',
		renderOptions: {
			showEars: true,
			showFin: true,
			placement: { capy: { ...DEFAULT_PLACEMENT }, bullshark: { ...DEFAULT_PLACEMENT } },
			animationPart: 'head',
		},
		name,
		price: 0,
		quantity: null,
		description: `VIP ${name} crown`,
		collection: 'vip',
	};
}
