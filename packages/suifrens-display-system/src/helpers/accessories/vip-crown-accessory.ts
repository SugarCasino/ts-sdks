// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SUIFREN_CANVAS_SIZE } from '../../constants/viewport.js';
import type { VipCrownAccessoryName } from '../../constants/vip-crowns.js';
import type {
	AccessoryMetadata,
	AccessoryPlacement,
	AccessoryViewport,
} from '../../types/accessory.type.js';

// The authored crown paths extend above and left of their original 3009px artboard.
// Match the padded SVG viewport at the original 3000 / 3009 rendering scale.
const VIEW_BOX = { x: -200, y: -600, width: 3209, height: 3609 };
const ORIGINAL_CROWN_ARTBOARD_SIZE = 3009;
const CROWN_SCALE = SUIFREN_CANVAS_SIZE / ORIGINAL_CROWN_ARTBOARD_SIZE;

export const VIP_CROWN_IMAGE_VIEWPORT: AccessoryViewport = {
	x: VIEW_BOX.x * CROWN_SCALE,
	y: VIEW_BOX.y * CROWN_SCALE,
	width: VIEW_BOX.width * CROWN_SCALE,
	height: VIEW_BOX.height * CROWN_SCALE,
};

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
