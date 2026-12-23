// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type {
	AnimationPart,
	AnimationPresetCatalogue,
	AnimationSequence,
	AnimationTrack,
	PartPose,
} from '../../types/animation.type.js';
import { type ArmPart, armTrack, type Beat, palm, track } from './track.ts';

type Timing = { name: string; duration: number };
type Rotations = { part: AnimationPart; duration: number; degrees: Array<number> };
type WaveArm = { part: ArmPart; duration: number; hold: boolean; phase?: number };

const NEUTRAL: PartPose = { rotate: 0, translate: { x: 0, y: 0 }, scale: { x: 1, y: 1 } };

function rotations({ part, duration, degrees }: Rotations): AnimationTrack {
	return track(
		part,
		...degrees.map((rotate, index) => [(duration * index) / (degrees.length - 1), rotate] as const),
	);
}

// The far (right) arm needs a smaller lift to clear the low edge of the muzzle.
function waveArmTrack({ part, duration, hold, phase = 0 }: WaveArm): AnimationTrack {
	const left = part === 'leftArm';
	const side = left ? 1 : -1;
	const peak = left ? 76 : 64;
	const raised = [
		[0.32, 0.94],
		[0.44, 0.51],
		[0.56, 1],
		[0.66, 0.54],
		[0.77, 0.93],
	] as const;
	return armTrack(
		part,
		[0, 0],
		[(0.09 + phase) * duration, -4 * side],
		...raised.map(([progress, lift]): Beat => [
			(progress + phase) * duration,
			palm(peak * lift * side),
		]),
		[duration, hold ? palm((left ? 60 : 48) * side) : 0],
	);
}

function singleWave({
	name,
	duration,
	arm,
	hold = false,
}: Timing & { arm: ArmPart; hold?: boolean }): AnimationSequence {
	const side = arm === 'leftArm' ? 1 : -1;
	return {
		name,
		duration,
		tracks: [
			waveArmTrack({ part: arm, duration, hold }),
			rotations({ part: 'head', duration, degrees: [0, -2 * side, 3 * side, -2 * side, 0] }),
		],
	};
}

function doubleWave({
	name,
	duration,
	hold = false,
}: Timing & { hold?: boolean }): AnimationSequence {
	return {
		name,
		duration,
		tracks: [
			waveArmTrack({ part: 'leftArm', duration, hold }),
			waveArmTrack({ part: 'rightArm', duration, hold, phase: 0.04 }),
			rotations({ part: 'head', duration, degrees: [0, -2, 3, -3, 3, -3, 0, hold ? -3 : 0] }),
			rotations({ part: 'body', duration, degrees: [0, 1, -1, 1, -1, 1, 0, 0] }),
		],
	};
}

const FIST_PUMP: AnimationSequence = {
	name: 'fistPump',
	duration: 1250,
	tracks: [
		armTrack(
			'rightArm',
			[0, 0],
			[162.5, 9],
			[425, palm(-59)],
			[625, palm(-31)],
			[812.5, palm(-62)],
			[1250, 0],
		),
		rotations({ part: 'head', duration: 1250, degrees: [0, 3, -5, 2, -6, 0] }),
	],
};

const SALUTE: AnimationSequence = {
	name: 'salute',
	duration: 1600,
	tracks: [
		armTrack('leftArm', [0, 0], [192, -5], [544, palm(83)], [1024, palm(83)], [1600, 0]),
		rotations({ part: 'head', duration: 1600, degrees: [0, 0, 5, 5, 2, 0] }),
	],
};

function gesture({
	name,
	duration,
	parts,
}: Timing & { parts: Array<[part: AnimationPart, degrees: Array<number>]> }): AnimationSequence {
	return {
		name,
		duration,
		tracks: parts.map(([part, degrees]) =>
			rotations({ part, duration, degrees: [0, ...degrees, 0] }),
		),
	};
}

function idleMoment({
	name,
	duration,
	parts,
}: Timing & {
	parts: Array<[part: AnimationPart, anticipation: PartPose, peak: PartPose]>;
}): AnimationSequence {
	return {
		name,
		duration,
		tracks: parts.map(([part, anticipation, peak]) =>
			track(
				part,
				[0, NEUTRAL],
				[duration * 0.18, anticipation],
				[duration * 0.42, peak],
				[duration * 0.62, peak],
				[duration, NEUTRAL],
			),
		),
	};
}

export const SOCIAL_PRESETS = {
	wave: singleWave({ name: 'wave', duration: 1700, arm: 'leftArm' }),
	waveRight: singleWave({ name: 'waveRight', duration: 1700, arm: 'rightArm' }),
	waveRightHeld: singleWave({ name: 'waveRightHeld', duration: 1400, arm: 'rightArm', hold: true }),
	doubleWave: doubleWave({ name: 'doubleWave', duration: 1950 }),
	doubleWaveHeld: doubleWave({ name: 'doubleWaveHeld', duration: 1800, hold: true }),
	fistPump: FIST_PUMP,
	shimmy: gesture({
		name: 'shimmy',
		duration: 1400,
		parts: [
			['body', [-3, 3, -3, 3]],
			['head', [3, -3, 3, -3]],
			['leftArm', [20, 6, 20, 6]],
			['rightArm', [-6, -20, -6, -20]],
		],
	}),
	salute: SALUTE,
	bow: gesture({
		name: 'bow',
		duration: 1200,
		parts: [
			['head', [-3, 9, 9]],
			['body', [-2, 4, 4]],
			['rightArm', [-5, 18, 18]],
		],
	}),
	idleCurious: idleMoment({
		name: 'idleCurious',
		duration: 2000,
		parts: [
			['head', { rotate: -2 }, { rotate: 6 }],
			['tail', { rotate: 1 }, { rotate: -3 }],
		],
	}),
	idleNod: idleMoment({
		name: 'idleNod',
		duration: 1500,
		parts: [
			[
				'head',
				{ rotate: -3, translate: { x: 0, y: -1 } },
				{ rotate: 3, translate: { x: 0, y: 2 } },
			],
		],
	}),
	idleFidget: idleMoment({
		name: 'idleFidget',
		duration: 1900,
		parts: [
			['tail', { rotate: -3 }, { rotate: 6 }],
			['fin', { rotate: 1 }, { rotate: -3 }],
			['head', { rotate: 1 }, { rotate: -2 }],
		],
	}),
	idleGreeting: idleMoment({
		name: 'idleGreeting',
		duration: 1800,
		parts: [
			['rightArm', { rotate: 3 }, { rotate: -18 }],
			['head', { rotate: 2 }, { rotate: -4 }],
		],
	}),
	idlePeek: idleMoment({
		name: 'idlePeek',
		duration: 2200,
		parts: [
			['head', { rotate: 2 }, { rotate: -6 }],
			['tail', { rotate: -1 }, { rotate: 3 }],
		],
	}),
} satisfies AnimationPresetCatalogue;
