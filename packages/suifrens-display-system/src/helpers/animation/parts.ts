// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { AnimationPart } from '../../types/animation.type.js';

type PartPivot = Readonly<{ x: number; y: number }>;

// Native SVG units per pose translation unit and per local artwork unit.
export const TRANSLATE_SCALE = 4;
export const PART_SCALE = 2.9166107177734375;

// Midpoint of the shoulder seam, in local arm units.
export const ARM_SHOULDER = { x: 76.45, y: 13.65 };
// Where the tail overlaps the torso, in local tail units.
const TAIL_ROOT = { x: 240, y: 150 };

const LEFT_ARM_ORIGIN = { x: 1002.9, y: 1719.3 };
const RIGHT_ARM_ORIGIN = { x: 1880.95, y: 1719.3 };
const TAIL_ORIGIN = { x: 468.15, y: 1761.65 };

// Native placement of each animated part's group.
export const PART_BASE_TRANSFORMS = {
	body: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 956.5,1516.1)`,
	head: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 848.15,585.65)`,
	nostrils: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 2037.2,948.05)`,
	leftArm: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, ${LEFT_ARM_ORIGIN.x},${LEFT_ARM_ORIGIN.y})`,
	rightArm: `matrix(-${PART_SCALE}, 0, 0, ${PART_SCALE}, ${RIGHT_ARM_ORIGIN.x},${RIGHT_ARM_ORIGIN.y})`,
	leftLeg: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 1042.6,1961.9)`,
	rightLeg: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 1463.45,1961.9)`,
	tail: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, ${TAIL_ORIGIN.x},${TAIL_ORIGIN.y})`,
	fin: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 1181.8,460.1)`,
} as const;

/**
 * Point each animated part rotates and scales around, in SVG units of the full-detail character
 * canvas.
 */
export const ANIMATION_PART_PIVOTS: Readonly<Record<AnimationPart, PartPivot>> = {
	body: { x: 1100, y: 1720 },
	// Shared neck joint: lower-left within both head silhouettes, just above the torso.
	head: { x: 1180, y: 1580 },
	leftArm: {
		x: LEFT_ARM_ORIGIN.x + ARM_SHOULDER.x * PART_SCALE,
		y: LEFT_ARM_ORIGIN.y + ARM_SHOULDER.y * PART_SCALE,
	},
	// The right arm is mirrored.
	rightArm: {
		x: RIGHT_ARM_ORIGIN.x - ARM_SHOULDER.x * PART_SCALE,
		y: RIGHT_ARM_ORIGIN.y + ARM_SHOULDER.y * PART_SCALE,
	},
	leftLeg: { x: 1042.6, y: 1961.9 },
	rightLeg: { x: 1463.45, y: 1961.9 },
	tail: {
		x: TAIL_ORIGIN.x + TAIL_ROOT.x * PART_SCALE,
		y: TAIL_ORIGIN.y + TAIL_ROOT.y * PART_SCALE,
	},
	fin: { x: 1008, y: 1486 },
};

const PART_PARENTS: Partial<Record<AnimationPart, AnimationPart>> = {
	head: 'body',
	leftArm: 'body',
	rightArm: 'body',
	leftLeg: 'body',
	rightLeg: 'body',
	tail: 'body',
	fin: 'head',
};

/** Yields the parents of a part, nearest first. */
export function* partAncestors(part: AnimationPart): Generator<AnimationPart> {
	let parent = PART_PARENTS[part];
	while (parent) {
		yield parent;
		parent = PART_PARENTS[parent];
	}
}

export function isAnimationPart(value: string | null): value is AnimationPart {
	return value != null && Object.hasOwn(ANIMATION_PART_PIVOTS, value);
}
