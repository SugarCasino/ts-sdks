// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { smoothstep } from '../../../src/utils/easing.js';

describe('smoothstep', () => {
	it.each([
		[0, 0],
		[0.25, 0.15625],
		[0.5, 0.5],
		[0.75, 0.84375],
		[1, 1],
	])('maps progress %s to %s', (progress, expected) => {
		expect(smoothstep(progress)).toBe(expected);
	});
});
