// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type {
	AnimationPart,
	AnimationTrack,
	EasingName,
	PartPose,
} from '../../types/animation.type.js';

export type ArmPart = 'leftArm' | 'rightArm';
export type LegPart = 'leftLeg' | 'rightLeg';
export type Beat = readonly [at: number, pose: PartPose | number, ease?: EasingName | undefined];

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

/**
 * Builds an arm rotation track. Between a palm pose and a plain one, the hand turns halfway, at
 * maximum angular speed. Matching the two easing slopes avoids a pause at the turn.
 */
export function armTrack(part: ArmPart, ...beats: Array<Beat>): AnimationTrack {
	const { keyframes } = track(part, ...beats);
	return {
		part,
		keyframes: keyframes.flatMap((frame, index) => {
			const previous = keyframes[index - 1];
			if (!previous || previous.pose.armRoll === frame.pose.armRoll) {
				return [frame];
			}
			const rotate = ((previous.pose.rotate ?? 0) + (frame.pose.rotate ?? 0)) / 2;
			return [
				{ at: (previous.at + frame.at) / 2, pose: { ...frame.pose, rotate }, ease: 'easeIn' },
				{ ...frame, ease: 'easeOut' },
			];
		}),
	};
}

export function shift({
	x = 0,
	y = 0,
	rotate,
}: {
	x?: number;
	y?: number;
	rotate?: number;
}): PartPose {
	return { ...(rotate != null && { rotate }), translate: { x, y } };
}

export function palm(rotate: number): PartPose {
	return { rotate, armRoll: true };
}
