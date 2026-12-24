// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import {
	ANIMATION_PART_PIVOTS,
	PART_SCALE,
	TRANSLATE_SCALE,
} from '../../helpers/animation/parts.ts';
import type {
	AnimationPart,
	AnimationSequence,
	LegPart,
	PartPose,
} from '../../types/animation.type.js';

type GaitTrack = [part: AnimationPart, poses: ReadonlyArray<PartPose>];

export type GaitProfile = {
	steps: ReadonlyArray<[rotation: number, lift: number]>;
	armSwing: number;
	lean: number;
	bob: number;
	depth?: number;
};

type Gait = { name: string; duration: number; tracks: ReadonlyArray<GaitTrack> };

type FootPivot = { rotate: number; anchor: keyof typeof FOOT_ANCHORS; dx?: number; dy?: number };

type RelativeFoot = { part: LegPart; body: PartPose; foot: PartPose };

type Stride = GaitProfile & { name: string; duration: number; legsAndHeadOnly?: boolean };

// Heel and toe contacts from the native sole, expressed in pose translation units.
const NATIVE_UNIT = PART_SCALE / TRANSLATE_SCALE;
const SOLE_HEIGHT = 240 * NATIVE_UNIT;
const HEEL_X = 37.6 * NATIVE_UNIT;
const TOE_X = 80.8 * NATIVE_UNIT;

const FOOT_ANCHORS = {
	hip: { x: 44 * NATIVE_UNIT, y: 131 * NATIVE_UNIT },
	toe: { x: TOE_X, y: SOLE_HEIGHT },
	heel: { x: HEEL_X, y: SOLE_HEIGHT },
};

function defineGait({ name, duration, tracks }: Gait): AnimationSequence {
	return {
		name,
		duration,
		tracks: tracks.map(([part, poses]) => ({
			part,
			keyframes: [...poses, poses[0]!].map((pose, index) => ({
				at: (index * duration) / poses.length,
				pose,
				ease: 'linear',
			})),
		})),
	};
}

export function footPose({ rotate, lift }: { rotate: number; lift: number }): PartPose {
	const radians = (rotate * Math.PI) / 180;
	const supportX = rotate > 0 ? TOE_X : HEEL_X;
	const soleY = supportX * Math.sin(radians) + SOLE_HEIGHT * Math.cos(radians);
	return { rotate, translate: { x: 0, y: SOLE_HEIGHT - soleY - lift } };
}

// The native leg group starts above the visible hip. Counter the offset
// when a kick hinges at the hip or a planted heel rolls onto the toe.
export function pivotFoot({ rotate, anchor, dx = 0, dy = 0 }: FootPivot): PartPose {
	const { x, y } = FOOT_ANCHORS[anchor];
	const radians = (rotate * Math.PI) / 180;
	const cos = Math.cos(radians);
	const sin = Math.sin(radians);
	return {
		rotate,
		translate: { x: x * (1 - cos) + y * sin + dx, y: y * (1 - cos) - x * sin + dy },
	};
}

// Convert a stage-space step to the moving torso's local coordinates.
// This keeps contact heights independent of which foot takes the weight.
export function relativeFoot({ part, body, foot }: RelativeFoot): PartPose {
	const origin = ANIMATION_PART_PIVOTS[part];
	const pivot = ANIMATION_PART_PIVOTS.body;
	const dx = (origin.x - pivot.x) / TRANSLATE_SCALE;
	const dy = (origin.y - pivot.y) / TRANSLATE_SCALE;
	const x = dx + (foot.translate?.x ?? 0) - (body.translate?.x ?? 0);
	const y = dy + (foot.translate?.y ?? 0) - (body.translate?.y ?? 0);
	const angle = body.rotate ?? 0;
	const radians = (angle * Math.PI) / 180;
	const cos = Math.cos(radians);
	const sin = Math.sin(radians);
	return {
		rotate: (foot.rotate ?? 0) - angle,
		translate: { x: x * cos + y * sin - dx, y: y * cos - x * sin - dy },
	};
}

export function defineStride({
	name,
	duration,
	steps,
	armSwing,
	lean,
	bob,
	depth = 0,
	legsAndHeadOnly = false,
}: Stride): AnimationSequence {
	const half = steps.length / 2;
	const body = steps.map((_, phase) => {
		const angle = (2 * Math.PI * phase) / steps.length;
		return {
			rotate: lean + 0.5 * Math.sin(angle),
			translate: { x: 0, y: depth - bob * Math.sin(angle) ** 2 },
		};
	});
	const feet = (part: LegPart) =>
		body.map((torso, phase) => {
			const [rotate, lift] = steps[(phase + (part === 'leftLeg' ? 0 : half)) % steps.length]!;
			const foot = footPose({ rotate, lift });
			return legsAndHeadOnly ? foot : relativeFoot({ part, body: torso, foot });
		});
	const arms = steps.map((_, phase) => ({
		rotate: armSwing * Math.cos((2 * Math.PI * phase) / steps.length),
	}));
	const oppositePhase = (poses: ReadonlyArray<PartPose>) => [
		...poses.slice(half),
		...poses.slice(0, half),
	];
	const tilt = ({
		amplitude,
		offset = 0,
	}: {
		amplitude: number;
		offset?: number;
	}): Array<PartPose> =>
		steps.map((_, phase) => ({
			rotate: offset + amplitude * Math.sin((2 * Math.PI * phase) / steps.length),
		}));

	const shared: Array<GaitTrack> = [
		['leftLeg', feet('leftLeg')],
		['rightLeg', feet('rightLeg')],
		['head', tilt({ amplitude: -armSwing * 0.06, offset: -lean * 0.5 })],
	];
	if (legsAndHeadOnly) {
		return defineGait({ name, duration, tracks: shared });
	}
	return defineGait({
		name,
		duration,
		tracks: [
			['leftArm', arms],
			['rightArm', oppositePhase(arms)],
			...shared,
			['tail', tilt({ amplitude: armSwing * 0.1 })],
			['fin', tilt({ amplitude: -armSwing * 0.06 })],
			['body', body],
		],
	});
}
