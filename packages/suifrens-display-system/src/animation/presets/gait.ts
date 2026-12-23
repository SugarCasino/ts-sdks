// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { getPartDefinition, PART_SCALE, TRANSLATE_SCALE } from '../../helpers/animation/parts.ts';
import type { AnimationPart, AnimationSequence, PartPose } from '../../types/animation.type.js';

type GaitTrack = [part: AnimationPart, poses: ReadonlyArray<PartPose>];

export type GaitProfile = {
	steps: ReadonlyArray<[rotation: number, lift: number]>;
	armSwing: number;
	lean: number;
	bob: number;
	depth?: number;
};

function defineGait(
	name: string,
	duration: number,
	tracks: ReadonlyArray<GaitTrack>,
): AnimationSequence {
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

// Heel and toe contacts from the native sole, expressed in pose translation units.
const NATIVE_UNIT = PART_SCALE / TRANSLATE_SCALE;
const SOLE_HEIGHT = 240 * NATIVE_UNIT;
const HEEL_X = 37.6 * NATIVE_UNIT;
const TOE_X = 80.8 * NATIVE_UNIT;

export function footPose(rotate: number, lift: number): PartPose {
	const radians = (rotate * Math.PI) / 180;
	const supportX = rotate > 0 ? TOE_X : HEEL_X;
	const soleY = supportX * Math.sin(radians) + SOLE_HEIGHT * Math.cos(radians);
	return { rotate, translate: { x: 0, y: SOLE_HEIGHT - soleY - lift } };
}

// The native leg group starts above the visible hip. Counter the offset
// when a kick hinges at the hip or a planted heel rolls onto the toe.
export function pivotFoot(
	rotate: number,
	anchor: 'hip' | 'toe' | 'heel',
	dx = 0,
	dy = 0,
): PartPose {
	const x = anchor === 'hip' ? 44 * NATIVE_UNIT : anchor === 'toe' ? TOE_X : HEEL_X;
	const y = anchor === 'hip' ? 131 * NATIVE_UNIT : SOLE_HEIGHT;
	const radians = (rotate * Math.PI) / 180;
	const cos = Math.cos(radians);
	const sin = Math.sin(radians);
	return {
		rotate,
		translate: { x: x * (1 - cos) + y * sin + dx, y: y * (1 - cos) - x * sin + dy },
	};
}

type Leg = 'leftLeg' | 'rightLeg';

// Convert a stage-space step to the moving torso's local coordinates.
// This keeps contact heights independent of which foot takes the weight.
export function relativeFoot(part: Leg, body: PartPose, foot: PartPose): PartPose {
	const origin = getPartDefinition(part).pivot;
	const pivot = getPartDefinition('body').pivot;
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

export function defineStride(
	name: string,
	duration: number,
	{ steps, armSwing, lean, bob, depth = 0 }: GaitProfile,
	legsAndHeadOnly = false,
): AnimationSequence {
	const half = steps.length / 2;
	const body = steps.map((_, phase) => {
		const angle = (2 * Math.PI * phase) / steps.length;
		return {
			rotate: lean + 0.5 * Math.sin(angle),
			translate: { x: 0, y: depth - bob * Math.sin(angle) ** 2 },
		};
	});
	const feet = (part: Leg) =>
		body.map((torso, phase) => {
			const [rotate, lift] = steps[(phase + (part === 'leftLeg' ? 0 : half)) % steps.length]!;
			const foot = footPose(rotate, lift);
			return legsAndHeadOnly ? foot : relativeFoot(part, torso, foot);
		});
	const arms = steps.map((_, phase) => ({
		rotate: armSwing * Math.cos((2 * Math.PI * phase) / steps.length),
	}));
	const oppositePhase = (poses: ReadonlyArray<PartPose>) => [
		...poses.slice(half),
		...poses.slice(0, half),
	];
	const tilt = (amplitude: number, offset = 0): Array<PartPose> =>
		steps.map((_, phase) => ({
			rotate: offset + amplitude * Math.sin((2 * Math.PI * phase) / steps.length),
		}));

	const shared: Array<GaitTrack> = [
		['leftLeg', feet('leftLeg')],
		['rightLeg', feet('rightLeg')],
		['head', tilt(-armSwing * 0.06, -lean * 0.5)],
	];
	if (legsAndHeadOnly) {
		return defineGait(name, duration, shared);
	}
	return defineGait(name, duration, [
		['leftArm', arms],
		['rightArm', oppositePhase(arms)],
		...shared,
		['tail', tilt(armSwing * 0.1)],
		['fin', tilt(-armSwing * 0.06)],
		['body', body],
	]);
}
