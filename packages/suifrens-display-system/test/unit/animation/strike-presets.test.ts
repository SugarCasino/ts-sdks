// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { getPresetSequence } from '../../../src/animation/presets/index.js';
import { composePartTransform } from '../../../src/helpers/animation/compose-part-transform.js';
import { PART_BASE_TRANSFORMS } from '../../../src/helpers/animation/parts.js';
import { interpolateSequencePoses } from '../../../src/helpers/animation/pose-interpolation.js';
import type { Matrix } from '../../../src/types/animation.type.js';
import { parseMatrix } from '../../../src/utils/matrix.js';

function pointOn([a, b, c, d, x, y]: Matrix, localX: number, localY: number) {
	return { x: a * localX + c * localY + x, y: b * localX + d * localY + y };
}

describe('strike presets', () => {
	it('moves the turned right fist forward through impact with a limited shoulder offset', () => {
		const punch = getPresetSequence('punch')!;
		const posesBefore = interpolateSequencePoses({ sequence: punch, time: 145 });
		const posesAtImpact = interpolateSequencePoses({ sequence: punch, time: 210 });
		expect(posesBefore.get('rightArm')?.armRoll).toBe(true);
		expect(posesAtImpact.get('rightArm')?.armRoll).toBe(true);
		const transformBefore = parseMatrix(
			composePartTransform({
				part: 'rightArm',
				baseTransform: PART_BASE_TRANSFORMS.rightArm,
				poses: posesBefore,
			}),
		)!;
		const transformAtImpact = parseMatrix(
			composePartTransform({
				part: 'rightArm',
				baseTransform: PART_BASE_TRANSFORMS.rightArm,
				poses: posesAtImpact,
			}),
		)!;
		const windUpGrip = pointOn(transformBefore, 33.7, 133.5);
		const strikeGrip = pointOn(transformAtImpact, 33.7, 133.5);
		expect(strikeGrip.x - windUpGrip.x).toBeGreaterThan(140);
		expect(Math.abs(strikeGrip.y - windUpGrip.y)).toBeLessThan(65);
		expect(posesAtImpact.get('rightArm')?.translate?.x).toBeLessThanOrEqual(8);
		expect(
			interpolateSequencePoses({ sequence: punch, time: punch.duration }).get('rightArm')?.armRoll,
		).not.toBe(true);
	});

	it('rocks the rear leg onto the toe, steps through, then returns to rest', () => {
		const kick = getPresetSequence('kick')!;
		const at = (ms: number) =>
			parseMatrix(
				composePartTransform({
					part: 'leftLeg',
					baseTransform: PART_BASE_TRANSFORMS.leftLeg,
					poses: interpolateSequencePoses({ sequence: kick, time: ms }),
				}),
			)!;
		const toe = (ms: number) => pointOn(at(ms), 80.8, 240);
		const heel = (ms: number) => pointOn(at(ms), 37.6, 240);
		expect(toe(150).y).toBeLessThan(toe(0).y - 10);
		expect(heel(150).y).toBeCloseTo(heel(0).y, 3);
		for (let t = 220; t <= 310; t += 5) {
			expect(Math.abs(toe(t).x - toe(0).x)).toBeLessThan(2);
			expect(Math.abs(toe(t).y - toe(0).y)).toBeLessThan(2);
		}
		expect(heel(280).y).toBeLessThan(heel(0).y - 35);
		expect(toe(400).x).toBeGreaterThan(toe(0).x + 30);
		expect(toe(400).y).toBeLessThan(toe(0).y - 20);
		expect(at(kick.duration)).toEqual(at(0));
	});

	it('anchors the strike at the hip as the body moves forward', () => {
		const kick = getPresetSequence('kick')!;
		const impact = interpolateSequencePoses({ sequence: kick, time: kick.duration / 2 });
		const foot = parseMatrix(
			composePartTransform({
				part: 'rightLeg',
				baseTransform: PART_BASE_TRANSFORMS.rightLeg,
				poses: impact,
			}),
		)!;
		const restFoot = parseMatrix(PART_BASE_TRANSFORMS.rightLeg)!;
		const hip = pointOn(foot, 44, 131);
		const restHip = pointOn(restFoot, 44, 131);
		expect(hip.x - restHip.x).toBeCloseTo(120, 4);
		expect(hip.y - restHip.y).toBeCloseTo(-20, 4);
		expect(pointOn(foot, 37, 218).x - pointOn(restFoot, 37, 218).x).toBeGreaterThan(280);
	});
});
