// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import {
	buildHeartPixels,
	HEART_HEIGHT,
	HEART_WIDTH,
} from '../../../src/helpers/battle/heart-pixels.js';

const keys = (pixels: Array<{ x: number; y: number }>) => pixels.map(({ x, y }) => `${x}:${y}`);

describe('buildHeartPixels', () => {
	const { outlinePixels, fillPixels } = buildHeartPixels();

	it('splits the 9x9 heart into disjoint outline and fill pixels', () => {
		expect([HEART_WIDTH, HEART_HEIGHT]).toStrictEqual([9, 9]);
		expect(outlinePixels.length + fillPixels.length).toBe(45);
		expect(new Set([...keys(outlinePixels), ...keys(fillPixels)]).size).toBe(45);
	});

	it('puts edge pixels in the outline and enclosed pixels in the fill', () => {
		expect(keys(outlinePixels)).toEqual(expect.arrayContaining(['2:0', '0:2', '4:7']));
		expect(keys(fillPixels)).toEqual(expect.arrayContaining(['4:3', '2:2']));
		expect(keys(fillPixels)).not.toContain('0:2');
	});
});
