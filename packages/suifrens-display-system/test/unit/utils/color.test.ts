// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { contrastColor, isLightHex } from '../../../src/utils/color.js';

describe('isLightHex', () => {
	it.each(['#ffffff', 'ffffff', '#ffe600', '#d0d0d0'])('treats %s as light', (color) => {
		expect(isLightHex(color)).toBe(true);
	});

	it.each(['#000000', '#c3c3c3', '#0057b8', '#fff', 'not-a-color', ''])(
		'treats %s as not light',
		(color) => {
			expect(isLightHex(color)).toBe(false);
		},
	);
});

describe('contrastColor', () => {
	it('returns the dark stroke on light colors', () => {
		expect(contrastColor('#ffffff')).toBe('#050916');
	});

	it('returns white on dark or invalid colors', () => {
		expect(contrastColor('#0057b8')).toBe('#ffffff');
		expect(contrastColor('invalid')).toBe('#ffffff');
	});
});
