// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { ANIMATION_PART_PIVOTS } from '../../../src/animation/index.js';
import { composePartTransform } from '../../../src/helpers/animation/compose-part-transform.js';
import type { AnimationPart, PartPose } from '../../../src/types/animation.type.js';
import { matrixToString, parseMatrix } from '../../../src/utils/matrix.js';

// Native capy and bullshark arms share these shoulder seams and mirrored bases.
describe('composePartTransform', () => {
	it.each([
		['leftArm', 2.9166107177734375, 1002.9],
		['rightArm', -2.9166107177734375, 1880.95],
	] as const)('%s keeps its shoulder fixed through the victory lift', (part, scaleX, originX) => {
		const local = { x: 76.45, y: 13.65 };
		const scaleY = 2.9166107177734375;
		const shoulder = { x: originX + scaleX * local.x, y: 1719.3 + scaleY * local.y };
		const base = `matrix(${scaleX},0,0,${scaleY},${originX},1719.3)`;
		for (const rotate of [-145, -135, -115, -24, 0, 24, 90, 120, 135, 140]) {
			const poses = new Map<AnimationPart, PartPose>([[part, { rotate }]]);
			const [a, b, c, d, e, f] = parseMatrix(
				composePartTransform({ part, baseTransform: base, poses }),
			)!;
			expect(a * local.x + c * local.y + e).toBeCloseTo(shoulder.x, 3);
			expect(b * local.x + d * local.y + f).toBeCloseTo(shoulder.y, 3);
		}
	});

	it.each(['body', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg', 'tail', 'fin'] as const)(
		'%s turns around its exported pivot',
		(part) => {
			const pivot = ANIMATION_PART_PIVOTS[part];
			const poses = new Map<AnimationPart, PartPose>([[part, { rotate: 90 }]]);
			const [a, b, c, d, e, f] = parseMatrix(
				composePartTransform({ part, baseTransform: undefined, poses }),
			)!;
			expect(a * pivot.x + c * pivot.y + e).toBeCloseTo(pivot.x, 3);
			expect(b * pivot.x + d * pivot.y + f).toBeCloseTo(pivot.y, 3);
		},
	);

	it.each([
		['leftArm', 2.9166107177734375, 1002.9],
		['rightArm', -2.9166107177734375, 1880.95],
	] as const)('%s rolls around both the shoulder and the accessory grip', (part, scaleX, x) => {
		const scaleY = Math.abs(scaleX);
		const y = 1719.3;
		const arm = matrixToString([scaleX, 0, 0, scaleY, x, y]);
		const grip = { x: 33.7, y: 133.5 };
		const accessory = matrixToString([1, 0, 0, 1, x + scaleX * grip.x, y + scaleY * grip.y]);
		const facing = (base: string, armRoll: boolean) =>
			parseMatrix(
				composePartTransform({
					part,
					baseTransform: base,
					poses: new Map<AnimationPart, PartPose>([
						[part, { rotate: 71, armRoll }],
						['body', { rotate: 4, translate: { x: 2, y: -3 } }],
					]),
				}),
			)!;
		const unrolled = facing(arm, false);
		const rolled = facing(arm, true);
		const [a, b, c, d, e, f] = unrolled;
		const [ra, rb, rc, rd, re, rf] = rolled;
		expect(ra * rd - rb * rc).toBeCloseTo(-(a * d - b * c), 4);
		for (const point of [{ x: 76.45, y: 13.65 }, grip]) {
			expect(ra * point.x + rc * point.y + re).toBeCloseTo(a * point.x + c * point.y + e, 3);
			expect(rb * point.x + rd * point.y + rf).toBeCloseTo(b * point.x + d * point.y + f, 3);
		}
		const accessoryRoll = facing(accessory, true);
		expect(accessoryRoll[4]).toBeCloseTo(ra * grip.x + rc * grip.y + re, 3);
		expect(accessoryRoll[5]).toBeCloseTo(rb * grip.x + rd * grip.y + rf, 3);
	});

	it('the fin rotates around its attachment point while inheriting head movement', () => {
		const result = parseMatrix(
			composePartTransform({
				part: 'fin',
				baseTransform: undefined,
				poses: new Map([
					['fin', { rotate: 90 }],
					['head', { translate: { x: 3, y: 4 } }],
				]),
			}),
		)!;
		// A rotation leaves its pivot fixed; head translation uses four SVG units per pose unit.
		expect(result[0] * 1008 + result[2] * 1486 + result[4]).toBeCloseTo(1020);
		expect(result[1] * 1008 + result[3] * 1486 + result[5]).toBeCloseTo(1502);
	});

	it('the bullshark tail swings around its root as the torso moves', () => {
		const scale = 2.9166107177734375;
		const base = `matrix(${scale},0,0,${scale},468.15,1761.65)`;
		const body = { rotate: 12, translate: { x: 6, y: -3 } };
		const root = { x: 240, y: 150 };
		const poses = new Map<AnimationPart, PartPose>([['body', body]]);
		const position = () => {
			const [a, b, c, d, e, f] = parseMatrix(
				composePartTransform({ part: 'tail', baseTransform: base, poses }),
			)!;
			return { x: a * root.x + c * root.y + e, y: b * root.x + d * root.y + f };
		};
		const neutral = position();
		for (const rotate of [-10, -4, 3, 10]) {
			poses.set('tail', { rotate });
			expect(position().x).toBeCloseTo(neutral.x, 3);
			expect(position().y).toBeCloseTo(neutral.y, 3);
		}
	});
});
