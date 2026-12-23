// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { AnimationPart, Matrix, PartPose } from '../../types/animation.type.js';
import {
	IDENTITY_MATRIX,
	matrixToString,
	multiplyMatrix,
	parseMatrix,
	rotateMatrix,
	scaleMatrix,
	translateMatrix,
} from '../../utils/matrix.js';
import { getPartDefinition, partAncestors, TRANSLATE_SCALE } from './parts.js';

function armRollTransform({ x, y }: { x: number; y: number }, side: 1 | -1): Matrix {
	// Native artwork coordinates: from the center of the shoulder seam to the grip.
	const dx = (33.7 - 76.45) * side;
	const dy = 133.5 - 13.65;
	const lengthSquared = dx * dx + dy * dy;
	const a = (2 * dx * dx) / lengthSquared - 1;
	const b = (2 * dx * dy) / lengthSquared;
	const d = (2 * dy * dy) / lengthSquared - 1;
	return [a, b, b, d, x - a * x - b * y, y - b * x - d * y];
}

const ARM_ROLL_TRANSFORMS: Partial<Record<AnimationPart, Matrix>> = {
	leftArm: armRollTransform(getPartDefinition('leftArm').pivot, 1),
	rightArm: armRollTransform(getPartDefinition('rightArm').pivot, -1),
};

function applyPose(matrix: Matrix, pose: PartPose, pivot: { x: number; y: number }): Matrix {
	let composed = matrix;
	if (pose.scale) {
		composed = multiplyMatrix(
			scaleMatrix(pose.scale.x ?? 1, pose.scale.y ?? 1, pivot.x, pivot.y),
			composed,
		);
	}
	if (pose.rotate != null) {
		composed = multiplyMatrix(rotateMatrix(pose.rotate, pivot.x, pivot.y), composed);
	}
	if (pose.translate) {
		composed = multiplyMatrix(
			translateMatrix(pose.translate.x * TRANSLATE_SCALE, pose.translate.y * TRANSLATE_SCALE),
			composed,
		);
	}
	return composed;
}

export function composePartTransform(
	part: AnimationPart,
	baseTransform: string | undefined,
	poses: ReadonlyMap<AnimationPart, PartPose>,
	skipArmRoll = false,
): string {
	let composed = parseMatrix(baseTransform) ?? IDENTITY_MATRIX;
	for (const current of [part, ...partAncestors(part)]) {
		const pose = poses.get(current);
		if (pose) {
			const armRoll = ARM_ROLL_TRANSFORMS[current];
			if (!skipArmRoll && pose.armRoll === true && armRoll) {
				composed = multiplyMatrix(armRoll, composed);
			}
			composed = applyPose(composed, pose, getPartDefinition(current).pivot);
		}
	}
	return matrixToString(composed);
}

/** Restores `transform`, removing the attribute when there is none. */
export function setTransformAttribute(element: Element, transform: string | undefined): void {
	if (transform == null) {
		element.removeAttribute('transform');
	} else {
		element.setAttribute('transform', transform);
	}
}
