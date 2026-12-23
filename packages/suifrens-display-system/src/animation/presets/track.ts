// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type {
	AnimationPart,
	AnimationTrack,
	EasingName,
	PartPose,
} from '../../types/animation.type.js';

type Beat = readonly [at: number, pose: PartPose | number, ease?: EasingName | undefined];

export function track(part: AnimationPart, ...beats: Array<Beat>): AnimationTrack {
	return {
		part,
		keyframes: beats.map(([at, pose, ease = 'easeInOut']) => ({
			at,
			pose: typeof pose === 'number' ? { rotate: pose } : pose,
			ease,
		})),
	};
}

export function offset(y: number, x = 0): PartPose {
	return { translate: { x, y } };
}

export function palm(rotate: number): PartPose {
	return { rotate, armRoll: true };
}
