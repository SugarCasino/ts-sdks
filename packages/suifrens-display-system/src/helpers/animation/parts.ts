// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { AnimationPart } from '../../types/animation.type.js';

type PartPivot = Readonly<{ x: number; y: number }>;

type PartDefinition = {
	pivot: PartPivot;
	parent?: AnimationPart;
};

// Native SVG units per pose translation unit and per local artwork unit.
export const TRANSLATE_SCALE = 4;
export const PART_SCALE = 2.9166107177734375;

// Native placement of each animated part's group.
export const PART_BASE_TRANSFORMS = {
	body: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 956.5,1516.1)`,
	head: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 848.15,585.65)`,
	nostrils: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 2037.2,948.05)`,
	leftArm: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 1002.9,1719.3)`,
	rightArm: `matrix(-${PART_SCALE}, 0, 0, ${PART_SCALE}, 1880.95,1719.3)`,
	leftLeg: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 1042.6,1961.9)`,
	rightLeg: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 1463.45,1961.9)`,
	tail: `matrix(${PART_SCALE}, 0, 0, ${PART_SCALE}, 468.15,1761.65)`,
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
	// Midpoint of the native shoulder seam (local 76.45, 13.65), not the SVG origin.
	leftArm: { x: 1225.87489, y: 1759.11174 },
	// Mirrored native shoulder seam; keep raised arms attached to the torso.
	rightArm: { x: 1657.97511, y: 1759.11174 },
	leftLeg: { x: 1042.6, y: 1961.9 },
	rightLeg: { x: 1463.45, y: 1961.9 },
	// Native tail root (240, 150) overlaps the torso on the right edge of the tail.
	tail: { x: 1168.13657, y: 2199.14161 },
	fin: { x: 1008, y: 1486 },
};

const PART_DEFINITIONS: Record<AnimationPart, PartDefinition> = {
	body: { pivot: ANIMATION_PART_PIVOTS.body },
	head: { pivot: ANIMATION_PART_PIVOTS.head, parent: 'body' },
	leftArm: { pivot: ANIMATION_PART_PIVOTS.leftArm, parent: 'body' },
	rightArm: { pivot: ANIMATION_PART_PIVOTS.rightArm, parent: 'body' },
	leftLeg: { pivot: ANIMATION_PART_PIVOTS.leftLeg, parent: 'body' },
	rightLeg: { pivot: ANIMATION_PART_PIVOTS.rightLeg, parent: 'body' },
	tail: { pivot: ANIMATION_PART_PIVOTS.tail, parent: 'body' },
	fin: { pivot: ANIMATION_PART_PIVOTS.fin, parent: 'head' },
};

export function getPartDefinition(part: AnimationPart): PartDefinition {
	return PART_DEFINITIONS[part];
}

/** Yields the parents of a part, nearest first. */
export function* partAncestors(part: AnimationPart): Generator<AnimationPart> {
	let parent = PART_DEFINITIONS[part].parent;
	while (parent) {
		yield parent;
		parent = PART_DEFINITIONS[parent].parent;
	}
}

export function isAnimationPart(value: string | null): value is AnimationPart {
	return value != null && Object.hasOwn(PART_DEFINITIONS, value);
}
