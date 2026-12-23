// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { AnimationPart, ArmPart, Matrix, PartPose } from '../../types/animation.type.js';
import {
	IDENTITY_MATRIX,
	matrixToString,
	multiplyMatrix,
	parseMatrix,
	rotateMatrix,
	scaleMatrix,
	translateMatrix,
} from '../../utils/matrix.js';
import { ANIMATION_PART_PIVOTS, ARM_SHOULDER, partAncestors, TRANSLATE_SCALE } from './parts.js';

type PartTransform = {
	part: AnimationPart;
	baseTransform: string | undefined;
	poses: ReadonlyMap<AnimationPart, PartPose>;
	isHandheld?: boolean;
};

// Center of the grip, in local arm units.
const ARM_GRIP = { x: 33.7, y: 133.5 };

// Reflects an arm across its shoulder-to-grip axis.
function armRollTransform(part: ArmPart): Matrix {
	const { x, y } = ANIMATION_PART_PIVOTS[part];
	const dx = (ARM_GRIP.x - ARM_SHOULDER.x) * (part === 'leftArm' ? 1 : -1);
	const dy = ARM_GRIP.y - ARM_SHOULDER.y;
	const lengthSquared = dx * dx + dy * dy;
	const a = (2 * dx * dx) / lengthSquared - 1;
	const b = (2 * dx * dy) / lengthSquared;
	const d = (2 * dy * dy) / lengthSquared - 1;
	return [a, b, b, d, x - a * x - b * y, y - b * x - d * y];
}

const ARM_ROLL_TRANSFORMS: Partial<Record<AnimationPart, Matrix>> = {
	leftArm: armRollTransform('leftArm'),
	rightArm: armRollTransform('rightArm'),
};

function applyPose({
	matrix,
	pose,
	pivot,
}: {
	matrix: Matrix;
	pose: PartPose;
	pivot: { x: number; y: number };
}): Matrix {
	let composed = matrix;
	if (pose.scale) {
		composed = multiplyMatrix(
			scaleMatrix({ x: pose.scale.x ?? 1, y: pose.scale.y ?? 1, pivot }),
			composed,
		);
	}
	if (pose.rotate != null) {
		composed = multiplyMatrix(rotateMatrix({ degrees: pose.rotate, pivot }), composed);
	}
	if (pose.translate) {
		composed = multiplyMatrix(
			translateMatrix({
				x: pose.translate.x * TRANSLATE_SCALE,
				y: pose.translate.y * TRANSLATE_SCALE,
			}),
			composed,
		);
	}
	return composed;
}

export function composePartTransform({
	part,
	baseTransform,
	poses,
	isHandheld = false,
}: PartTransform): string {
	let composed = parseMatrix(baseTransform) ?? IDENTITY_MATRIX;
	for (const current of [part, ...partAncestors(part)]) {
		const pose = poses.get(current);
		if (pose) {
			const armRoll = ARM_ROLL_TRANSFORMS[current];
			if (!isHandheld && pose.armRoll === true && armRoll) {
				composed = multiplyMatrix(armRoll, composed);
			}
			composed = applyPose({
				matrix: composed,
				pose,
				pivot: ANIMATION_PART_PIVOTS[current],
			});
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
