// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SUIFREN_CANVAS_SIZE } from '../../constants/viewport.js';
import type { AccessoryPlacement } from '../../types/accessory.type.js';

const DEFAULT_ORIGIN = SUIFREN_CANVAS_SIZE / 2;
const SCALE_EPSILON = 0.0001;

export function buildPlacementTransform(placement?: AccessoryPlacement): string | undefined {
	if (!placement) {
		return undefined;
	}

	const transforms: Array<string> = [];
	const {
		x = 0,
		y = 0,
		rotation = 0,
		scale = 1,
		originX = DEFAULT_ORIGIN,
		originY = DEFAULT_ORIGIN,
	} = placement;

	if (x !== 0 || y !== 0) {
		transforms.push(`translate(${x} ${y})`);
	}
	if (rotation !== 0) {
		transforms.push(`rotate(${rotation} ${originX} ${originY})`);
	}
	if (Math.abs(scale - 1) > SCALE_EPSILON) {
		transforms.push(
			`translate(${originX} ${originY})`,
			`scale(${scale})`,
			`translate(${-originX} ${-originY})`,
		);
	}

	return transforms.length > 0 ? transforms.join(' ') : undefined;
}
