// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	interpolatePartPose,
	interpolatePose,
} from '../../../src/helpers/animation/pose-interpolation.js';
import type { AnimationTrack } from '../../../src/types/animation.type.js';

describe('interpolatePartPose', () => {
	it('missing transforms interpolate from neutral values', () => {
		expect(
			interpolatePartPose({
				from: undefined,
				to: { rotate: 20, translate: { x: 8, y: -4 }, scale: { x: 3 } },
				eased: 0.5,
				atDestination: false,
			}),
		).toEqual({ rotate: 10, translate: { x: 4, y: -2 }, scale: { x: 2, y: 1 } });
	});

	it('mirroring switches sign at the midpoint while the other axis interpolates', () => {
		const from = { scale: { x: -1, y: 1 } };
		const to = { scale: { x: 1, y: 3 } };
		expect(interpolatePartPose({ from, to, eased: 0.25, atDestination: false })?.scale).toEqual({
			x: -1,
			y: 1.5,
		});
		expect(interpolatePartPose({ from, to, eased: 0.5, atDestination: false })?.scale).toEqual({
			x: 1,
			y: 2,
		});
	});

	it('turns the arm at the authored keyframe while interpolating rotation around it', () => {
		const track: AnimationTrack = {
			part: 'leftArm',
			keyframes: [
				{ at: 0, pose: { rotate: 0 } },
				{ at: 80, pose: { rotate: 90, armRoll: true } },
				{ at: 160, pose: { rotate: 0 } },
			],
		};
		expect(interpolatePose(track, 79)?.armRoll).toBeUndefined();
		expect(interpolatePose(track, 80)).toEqual({ rotate: 90, armRoll: true });
		expect(interpolatePose(track, 120)).toEqual({ rotate: 45, armRoll: true });
		expect(interpolatePose(track, 160)).toEqual({ rotate: 0 });
	});

	it('transitions omit empty poses while an empty authored pose remains on its track', () => {
		expect(
			interpolatePartPose({ from: {}, to: undefined, eased: 0.5, atDestination: false }),
		).toBeUndefined();
		expect(
			interpolatePose(
				{
					part: 'body',
					keyframes: [
						{ at: 0, pose: {} },
						{ at: 10, pose: {} },
					],
				},
				5,
			),
		).toEqual({});
	});
});
