// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { HEX_COLOR_PATTERN } from '../constants/patterns.js';

const DARK_STROKE = '#050916';
const LIGHT_COLOR_LUMA_THRESHOLD = 196;
const RGB_LUMA_WEIGHTS = { red: 0.2126, green: 0.7152, blue: 0.0722 };

/** Whether a six-digit hex color, with or without `#`, is light enough to need dark text. */
export function isLightHex(value: string): boolean {
	const hex = value.startsWith('#') ? value : `#${value}`;
	if (!HEX_COLOR_PATTERN.test(hex)) {
		return false;
	}
	const red = parseInt(hex.slice(1, 3), 16);
	const green = parseInt(hex.slice(3, 5), 16);
	const blue = parseInt(hex.slice(5, 7), 16);
	const luma =
		red * RGB_LUMA_WEIGHTS.red + green * RGB_LUMA_WEIGHTS.green + blue * RGB_LUMA_WEIGHTS.blue;
	return luma >= LIGHT_COLOR_LUMA_THRESHOLD;
}

/** Text or stroke color that stays readable on the given background. */
export function contrastColor(value: string): '#ffffff' | typeof DARK_STROKE {
	return isLightHex(value) ? DARK_STROKE : '#ffffff';
}
