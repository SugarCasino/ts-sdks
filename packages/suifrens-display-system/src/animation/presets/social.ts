// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type {
	AnimationKeyframe,
	AnimationPart,
	AnimationPresetCatalogue,
	AnimationSequence,
	AnimationTrack,
	PartPose,
} from '../../types/animation.type.js';

type RotationBeat = [progress: number, degrees: number, armRoll?: boolean];
type Arm = 'leftArm' | 'rightArm';

const NEUTRAL: PartPose = { rotate: 0, translate: { x: 0, y: 0 }, scale: { x: 1, y: 1 } };

function evenlySpacedTrack(
	part: AnimationPart,
	duration: number,
	poses: Array<PartPose>,
): AnimationTrack {
	return {
		part,
		keyframes: poses.map((pose, index) => ({
			at: (duration * index) / (poses.length - 1),
			pose,
			ease: 'easeInOut',
		})),
	};
}

// Turn the palm at maximum angular speed, halfway through the lift or
// recovery. Matching the two easing slopes avoids a pause at the turn.
function rotationTrack(
	part: Arm,
	duration: number,
	beats: ReadonlyArray<RotationBeat>,
	direction: 1 | -1 = 1,
): AnimationTrack {
	const keyframes: Array<AnimationKeyframe> = [];
	for (const [progress, degrees, armRoll] of beats) {
		const at = progress * duration;
		const rotate = degrees * direction || 0;
		const facing = armRoll === true ? { armRoll } : {};
		const previous = keyframes.at(-1);
		const turn = previous != null && previous.pose.armRoll !== armRoll;
		if (turn) {
			keyframes.push({
				at: (previous.at + at) / 2,
				pose: { rotate: ((previous.pose.rotate ?? 0) + rotate) / 2, ...facing },
				ease: 'easeIn',
			});
		}
		keyframes.push({ at, pose: { rotate, ...facing }, ease: turn ? 'easeOut' : 'easeInOut' });
	}
	return { part, keyframes };
}

function rotations(part: AnimationPart, duration: number, degrees: Array<number>): AnimationTrack {
	return evenlySpacedTrack(
		part,
		duration,
		degrees.map((rotate) => ({ rotate })),
	);
}

// The far (right) arm needs a smaller lift to clear the low edge of the muzzle.
function waveArmTrack(part: Arm, duration: number, hold: boolean, phase = 0): AnimationTrack {
	const left = part === 'leftArm';
	const peak = left ? 76 : 64;
	const raised: ReadonlyArray<RotationBeat> = [
		[0.09 + phase, -4],
		[0.32 + phase, peak * 0.94, true],
		[0.44 + phase, peak * 0.51, true],
		[0.56 + phase, peak, true],
		[0.66 + phase, peak * 0.54, true],
		[0.77 + phase, peak * 0.93, true],
	];
	const lowered: ReadonlyArray<RotationBeat> = hold ? [[1, left ? 60 : 48, true]] : [[1, 0]];
	return rotationTrack(part, duration, [[0, 0], ...raised, ...lowered], left ? 1 : -1);
}

function singleWave(
	name: string,
	duration: number,
	side: 'left' | 'right',
	hold: boolean,
): AnimationSequence {
	const arm = side === 'left' ? 'leftArm' : 'rightArm';
	const direction = side === 'left' ? 1 : -1;
	return {
		name,
		duration,
		tracks: [
			waveArmTrack(arm, duration, hold),
			rotations('head', duration, [0, -2 * direction, 3 * direction, -2 * direction, 0]),
		],
	};
}

function doubleWave(name: string, duration: number, hold: boolean): AnimationSequence {
	const tracks = [
		waveArmTrack('leftArm', duration, hold),
		waveArmTrack('rightArm', duration, hold, 0.04),
		rotations('head', duration, [0, -2, 3, -3, 3, -3, 0, hold ? -3 : 0]),
		rotations('body', duration, [0, 1, -1, 1, -1, 1, 0, 0]),
	];
	return { name, duration, tracks };
}

const FIST_PUMP: AnimationSequence = {
	name: 'fistPump',
	duration: 1250,
	tracks: [
		rotationTrack('rightArm', 1250, [
			[0, 0],
			[0.13, 9],
			[0.34, -59, true],
			[0.5, -31, true],
			[0.65, -62, true],
			[1, 0],
		]),
		rotations('head', 1250, [0, 3, -5, 2, -6, 0]),
	],
};

const SALUTE: AnimationSequence = {
	name: 'salute',
	duration: 1600,
	tracks: [
		rotationTrack('leftArm', 1600, [
			[0, 0],
			[0.12, -5],
			[0.34, 83, true],
			[0.64, 83, true],
			[1, 0],
		]),
		rotations('head', 1600, [0, 0, 5, 5, 2, 0]),
	],
};

function gesture(
	name: string,
	duration: number,
	parts: Array<[part: AnimationPart, degrees: Array<number>]>,
): AnimationSequence {
	return {
		name,
		duration,
		tracks: parts.map(([part, degrees]) => rotations(part, duration, [0, ...degrees, 0])),
	};
}

function idleMoment(
	name: string,
	duration: number,
	parts: Array<[part: AnimationPart, anticipation: PartPose, peak: PartPose]>,
): AnimationSequence {
	return {
		name,
		duration,
		tracks: parts.map(([part, anticipation, peak]) => ({
			part,
			keyframes: [
				{ at: 0, pose: NEUTRAL, ease: 'easeInOut' },
				{ at: duration * 0.18, pose: anticipation, ease: 'easeInOut' },
				{ at: duration * 0.42, pose: peak, ease: 'easeInOut' },
				{ at: duration * 0.62, pose: peak, ease: 'easeInOut' },
				{ at: duration, pose: NEUTRAL, ease: 'easeInOut' },
			],
		})),
	};
}

export const SOCIAL_PRESETS = {
	wave: singleWave('wave', 1700, 'left', false),
	waveRight: singleWave('waveRight', 1700, 'right', false),
	waveRightHeld: singleWave('waveRightHeld', 1400, 'right', true),
	doubleWave: doubleWave('doubleWave', 1950, false),
	doubleWaveHeld: doubleWave('doubleWaveHeld', 1800, true),
	fistPump: FIST_PUMP,
	shimmy: gesture('shimmy', 1400, [
		['body', [-3, 3, -3, 3]],
		['head', [3, -3, 3, -3]],
		['leftArm', [20, 6, 20, 6]],
		['rightArm', [-6, -20, -6, -20]],
	]),
	salute: SALUTE,
	bow: gesture('bow', 1200, [
		['head', [-3, 9, 9]],
		['body', [-2, 4, 4]],
		['rightArm', [-5, 18, 18]],
	]),
	idleCurious: idleMoment('idleCurious', 2000, [
		['head', { rotate: -2 }, { rotate: 6 }],
		['tail', { rotate: 1 }, { rotate: -3 }],
	]),
	idleNod: idleMoment('idleNod', 1500, [
		['head', { rotate: -3, translate: { x: 0, y: -1 } }, { rotate: 3, translate: { x: 0, y: 2 } }],
	]),
	idleFidget: idleMoment('idleFidget', 1900, [
		['tail', { rotate: -3 }, { rotate: 6 }],
		['fin', { rotate: 1 }, { rotate: -3 }],
		['head', { rotate: 1 }, { rotate: -2 }],
	]),
	idleGreeting: idleMoment('idleGreeting', 1800, [
		['rightArm', { rotate: 3 }, { rotate: -18 }],
		['head', { rotate: 2 }, { rotate: -4 }],
	]),
	idlePeek: idleMoment('idlePeek', 2200, [
		['head', { rotate: 2 }, { rotate: -6 }],
		['tail', { rotate: -1 }, { rotate: 3 }],
	]),
} satisfies AnimationPresetCatalogue;
