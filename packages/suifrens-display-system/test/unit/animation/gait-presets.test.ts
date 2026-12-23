// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import {
	type AnimationPresetName,
	getPresetDurationMs,
	getPresetSequence,
} from '../../../src/animation/presets/index.js';
import { composePartTransform } from '../../../src/helpers/animation/compose-part-transform.js';
import { PART_BASE_TRANSFORMS } from '../../../src/helpers/animation/parts.js';
import { sampleAnimationSequence } from '../../../src/helpers/animation/pose-interpolation.js';
import type { LegPart } from '../../../src/types/animation.type.js';
import { parseMatrix } from '../../../src/utils/matrix.js';

function step(name: AnimationPresetName, part: LegPart, phase: number) {
	const sequence = getPresetSequence(name);
	const pose = sampleAnimationSequence({ sequence, time: sequence.duration * phase });
	const base = PART_BASE_TRANSFORMS[part];
	const [a, b, c, d, e, f] = parseMatrix(
		composePartTransform({ part, baseTransform: base, poses: pose }),
	)!;
	const origin = parseMatrix(base)!;
	// Compare actual heel and toe positions after the parent body's lean and bounce.
	return {
		x: a * 37.6 + c * 240 + e - origin[4],
		y: Math.max(b * 37.6, b * 80.8) + d * 240 + f,
	};
}

describe('shared gait presets', () => {
	it.each([
		['walk', 45],
		['walkLite', 45],
		['run', 75],
		['sprint', 110],
		['crouchWalk', 28],
	] as const)(
		'grounds %s at contact, lifts on recovery and staggers the feet by half a stride',
		(name, lift) => {
			for (const phase of [0, 0.125, 0.25]) {
				const first = step(name, 'leftLeg', phase);
				const second = step(name, 'rightLeg', phase + 0.5);
				expect(first.x).toBeCloseTo(second.x, 3);
				expect(first.y).toBeCloseTo(second.y, 3);
				expect(first.y).toBeCloseTo(2661.8866, 2);
			}
			expect(step(name, 'leftLeg', 0).y - step(name, 'leftLeg', 0.75).y).toBeGreaterThan(lift);
			expect(step(name, 'leftLeg', 0).x).toBeGreaterThan(step(name, 'leftLeg', 0.375).x);
		},
	);
	it('uses the walking contacts with a stationary torso in the reduced walk', () => {
		expect(getPresetSequence('walkLite').tracks.map(({ part }) => part)).toEqual([
			'leftLeg',
			'rightLeg',
			'head',
		]);
		for (const phase of [0, 0.25, 0.5, 0.75]) {
			const lite = step('walkLite', 'leftLeg', phase);
			const full = step('walk', 'leftLeg', phase);
			expect(lite.x).toBeCloseTo(full.x, 3);
			expect(lite.y).toBeCloseTo(full.y, 3);
		}
	});
	it('changes the cadence of the entire sprint and clears the floor between strides', () => {
		const sprint = getPresetSequence('sprint');
		expect(sprint.tracks.map(({ part }) => part)).toEqual(
			expect.arrayContaining(['body', 'head', 'leftLeg', 'rightLeg', 'leftArm', 'rightArm']),
		);
		for (const rate of [0.25, 0.5, 1, 1.5, 2, 3]) {
			expect(getPresetDurationMs({ preset: 'sprint', playback: { speed: rate } })).toBeCloseTo(
				sprint.duration / rate,
			);
		}
		for (const leg of ['leftLeg', 'rightLeg'] as const) {
			expect(step('sprint', leg, 0.375).y).toBeLessThan(2650);
		}
	});
});
