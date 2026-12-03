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
import { getPartDefinition, partAncestors } from './parts.js';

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
): string {
	let composed = parseMatrix(baseTransform) ?? IDENTITY_MATRIX;
	for (const current of [part, ...partAncestors(part)]) {
		const pose = poses.get(current);
		if (pose) {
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
