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
import { getPartDefinition } from './parts.js';

const TRANSLATE_SCALE = 4;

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
	pivotOverride?: { x: number; y: number },
): string {
	const definition = getPartDefinition(part);
	let composed = parseMatrix(baseTransform) ?? IDENTITY_MATRIX;
	const pose = poses.get(part);
	if (pose) {
		composed = applyPose(composed, pose, pivotOverride ?? definition.pivot);
	}
	let parent = definition.parent;
	while (parent) {
		const parentDefinition = getPartDefinition(parent);
		const parentPose = poses.get(parent);
		if (parentPose) {
			composed = applyPose(composed, parentPose, parentDefinition.pivot);
		}
		parent = parentDefinition.parent;
	}
	return matrixToString(composed);
}
