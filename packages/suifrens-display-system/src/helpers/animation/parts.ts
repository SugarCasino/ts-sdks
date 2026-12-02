// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { WHITESPACE_PATTERN } from '../../constants/patterns.js';
import type { AnimationPart } from '../../types/animation.type.js';

type PartDefinition = {
	pivot: { x: number; y: number };
	autoDetectTransforms: Array<string>;
	parent?: AnimationPart;
};

function normalizeTransform(transform: string): string {
	return transform.replace(WHITESPACE_PATTERN, '').toLowerCase();
}

function createTransformLookup<TPart extends AnimationPart>(
	definitions: Record<TPart, PartDefinition>,
): Map<string, TPart> {
	const lookup = new Map<string, TPart>();
	for (const part in definitions) {
		if (!Object.hasOwn(definitions, part)) {
			continue;
		}
		for (const transform of definitions[part].autoDetectTransforms) {
			lookup.set(normalizeTransform(transform), part);
		}
	}
	return lookup;
}

// Native placement of each animated part; components render these and detection matches them.
export const PART_BASE_TRANSFORMS = {
	body: 'matrix(2.9166107177734375, 0, 0, 2.9166107177734375, 956.5,1516.1)',
	head: 'matrix(2.9166107177734375, 0, 0, 2.9166107177734375, 848.15,585.65)',
	nostrils: 'matrix(2.9166107177734375, 0, 0, 2.9166107177734375, 2037.2,948.05)',
	leftArm: 'matrix(2.9166107177734375, 0, 0, 2.9166107177734375, 1002.9,1719.3)',
	rightArm: 'matrix(-2.9166107177734375, 0, 0, 2.9166107177734375, 1880.95,1719.3)',
	leftLeg: 'matrix(2.9166107177734375, 0, 0, 2.9166107177734375, 1042.6,1961.9)',
	rightLeg: 'matrix(2.9166107177734375, 0, 0, 2.9166107177734375, 1463.45,1961.9)',
	tail: 'matrix(2.9166107177734375, 0, 0, 2.9166107177734375, 468.15,1761.65)',
	fin: 'matrix(2.9166107177734375, 0, 0, 2.9166107177734375, 1181.8,460.1)',
} as const;

const PART_DEFINITIONS: Record<AnimationPart, PartDefinition> = {
	body: {
		pivot: { x: 1100, y: 1720 },
		autoDetectTransforms: [PART_BASE_TRANSFORMS.body],
	},
	head: {
		// Shared neck joint: lower-left within both head silhouettes, just above the torso.
		pivot: { x: 1180, y: 1580 },
		parent: 'body',
		autoDetectTransforms: [PART_BASE_TRANSFORMS.head, PART_BASE_TRANSFORMS.nostrils],
	},
	leftArm: {
		// Midpoint of the native shoulder seam (local 76.45, 13.65), not the SVG origin.
		pivot: { x: 1225.87489, y: 1759.11174 },
		parent: 'body',
		autoDetectTransforms: [
			PART_BASE_TRANSFORMS.leftArm,
			'matrix(2.9166107177734375,0,0,-2.9166107177734375,1002.9,2019.3)',
		],
	},
	rightArm: {
		// Mirrored native shoulder seam; keep raised arms attached to the torso.
		pivot: { x: 1657.97511, y: 1759.11174 },
		parent: 'body',
		autoDetectTransforms: [
			PART_BASE_TRANSFORMS.rightArm,
			'matrix(-2.9166107177734375,0,0,-2.9166107177734375,1780.95,2069.3)',
		],
	},
	leftLeg: {
		pivot: { x: 1042.6, y: 1961.9 },
		parent: 'body',
		autoDetectTransforms: [PART_BASE_TRANSFORMS.leftLeg],
	},
	rightLeg: {
		pivot: { x: 1463.45, y: 1961.9 },
		parent: 'body',
		autoDetectTransforms: [PART_BASE_TRANSFORMS.rightLeg],
	},
	tail: {
		// Native tail root (240, 150) overlaps the torso on the right edge of the tail.
		pivot: { x: 1168.13657, y: 2199.14161 },
		parent: 'body',
		autoDetectTransforms: [PART_BASE_TRANSFORMS.tail],
	},
	fin: {
		pivot: { x: 1008, y: 1486 },
		parent: 'head',
		autoDetectTransforms: [PART_BASE_TRANSFORMS.fin],
	},
};

const TRANSFORM_LOOKUP = createTransformLookup(PART_DEFINITIONS);

export function getPartDefinition(part: AnimationPart): PartDefinition {
	return PART_DEFINITIONS[part];
}

export function matchPartByTransform(transform: string | null): AnimationPart | null {
	if (transform == null || transform === '') {
		return null;
	}
	const normalized = normalizeTransform(transform);
	return TRANSFORM_LOOKUP.get(normalized) ?? null;
}
