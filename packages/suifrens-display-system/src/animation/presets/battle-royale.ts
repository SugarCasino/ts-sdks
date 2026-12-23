// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type {
	AnimationPresetCatalogue,
	AnimationSequence,
	AnimationTrack,
	EasingName,
	PartPose,
} from '../../types/animation.type.js';
import { defineStride, footPose, pivotFoot, relativeFoot } from './gait.ts';
import { armTrack, type LegPart, palm, shift, track } from './track.ts';

const RUN_SEQUENCE = defineStride({
	name: 'run',
	duration: 900,
	steps: [
		[-12, 0],
		[-8, 0],
		[0, 0],
		[9, 0],
		[13, 6],
		[11, 16],
		[3, 22],
		[-7, 12],
	],
	armSwing: 16,
	lean: 1.4,
	bob: 4,
});

const SPRINT_SEQUENCE = defineStride({
	name: 'sprint',
	duration: 700,
	// Release the trailing foot before the next contact for a short flight phase.
	steps: [
		[-16, 0],
		[-10, 0],
		[1, 0],
		[12, 4],
		[17, 15],
		[14, 29],
		[3, 32],
		[-11, 18],
	],
	armSwing: 24,
	lean: 2.8,
	bob: 6,
});

const CROUCH_WALK_SEQUENCE = defineStride({
	name: 'crouchWalk',
	duration: 1200,
	steps: [
		[-8, 0],
		[-5, 0],
		[-2, 0],
		[2, 0],
		[6, 0],
		[4, 6],
		[-1, 9],
		[-6, 5],
	],
	armSwing: 9,
	lean: 4,
	bob: 1.5,
	depth: 20,
});

type Stance = [at: number, torso: PartPose, rear?: PartPose, lead?: PartPose, ease?: EasingName];
const REST: PartPose = shift({ rotate: 0 });

// Support feet are authored relative to the stage. Each track uses the same
// timing so the legs counter the torso's dip and roll through contact.
function stance(...beats: Array<Stance>): Array<AnimationTrack> {
	const leg = (part: LegPart) =>
		track(
			part,
			...beats.map(
				([at, body, rear = REST, lead = REST, ease]) =>
					[at, relativeFoot({ part, body, foot: part === 'leftLeg' ? rear : lead }), ease] as const,
			),
		);
	return [
		track('body', ...beats.map(([at, body, , , ease]) => [at, body, ease] as const)),
		leg('leftLeg'),
		leg('rightLeg'),
	];
}

const LOW = shift({ rotate: 4, x: 5, y: 20 });
const CROUCH_SEQUENCE: AnimationSequence = {
	name: 'crouch',
	duration: 1000,
	tracks: [
		...stance([0, LOW], [520, shift({ rotate: 5, x: 6, y: 23 })], [1000, LOW]),
		track('head', [0, -2], [560, -1], [1000, -2]),
		track('leftArm', [0, 18], [520, 20], [1000, 18]),
		track('rightArm', [0, -12], [520, -16], [1000, -12]),
		track('tail', [0, 2], [550, -2], [1000, 2]),
		track('fin', [0, -1], [550, 1], [1000, -1]),
	],
};

// End in the exact resting crouch, ready to wait or move again.
const SLIDE_SEQUENCE: AnimationSequence = {
	name: 'slide',
	duration: 650,
	tracks: [
		...stance(
			[0, REST],
			[95, shift({ rotate: 5, x: -3, y: 10 })],
			[
				250,
				shift({ rotate: -10, x: 23, y: 34 }),
				footPose({ rotate: -6, lift: 0 }),
				footPose({ rotate: -29, lift: 2 }),
				'easeOut',
			],
			[
				425,
				shift({ rotate: -6, x: 28, y: 31 }),
				footPose({ rotate: -5, lift: 0 }),
				footPose({ rotate: -24, lift: 0 }),
			],
			[650, LOW],
		),
		track('head', [0, 0], [95, -2], [260, 8], [440, 6], [650, -2]),
		track('leftArm', [0, 0], [100, -8], [280, 39], [425, 32], [650, 18]),
		track('rightArm', [0, 0], [140, -24], [300, -40], [650, -12]),
		track('tail', [0, 0], [300, 9], [650, 2]),
		track('fin', [0, 0], [300, -4], [650, -1]),
	],
};

const OURAH_SEQUENCE: AnimationSequence = {
	name: 'ourah',
	duration: 900,
	tracks: [
		...stance(
			[0, REST],
			[135, shift({ rotate: 3, x: -4, y: 9 })],
			[330, shift({ rotate: -3, x: 3, y: -7 })],
			[530, shift({ rotate: 1, x: 1, y: 2 })],
			[680, shift({ rotate: -1, x: 2, y: -3 })],
			[900, REST],
		),
		track('head', [0, 0], [145, 3], [345, -6], [560, 2], [720, -3], [900, 0]),
		armTrack(
			'leftArm',
			[0, 0],
			[135, -18],
			[325, palm(62)],
			[520, palm(40)],
			[665, palm(56)],
			[900, 0],
		),
		armTrack(
			'rightArm',
			[0, 0],
			[135, 12],
			[325, palm(-52)],
			[520, palm(-33)],
			[665, palm(-44)],
			[900, 0],
		),
		track('tail', [0, 0], [365, 6], [550, -3], [900, 0]),
		track('fin', [0, 0], [365, -3], [550, 2], [900, 0]),
	],
};

const SHOWING_SEQUENCE: AnimationSequence = {
	name: 'showing',
	duration: 950,
	tracks: [
		...stance(
			[0, REST],
			[125, shift({ rotate: -1, x: -5, y: 2 })],
			[340, shift({ rotate: 2, x: 12, y: -2 }), pivotFoot({ rotate: 6, anchor: 'toe' })],
			[625, shift({ rotate: 1, x: 9, y: 0 }), pivotFoot({ rotate: 4, anchor: 'toe' })],
			[950, REST],
		),
		track('head', [0, 0], [190, -4], [360, 3], [620, 1], [950, 0]),
		armTrack(
			'rightArm',
			[0, 0],
			[110, 7],
			[330, palm(-65)],
			[490, palm(-57)],
			[650, palm(-61)],
			[950, 0],
		),
		track('leftArm', [0, 0], [150, -10], [350, 12], [650, 9], [950, 0]),
		track('tail', [0, 0], [350, 5], [950, 0]),
		track('fin', [0, 0], [380, -2], [950, 0]),
	],
};

const VICTORY_SEQUENCE: AnimationSequence = {
	name: 'victory',
	duration: 900,
	tracks: [
		...stance(
			[0, REST],
			[120, shift({ rotate: 1, x: -2, y: 7 })],
			[310, shift({ rotate: -3, x: 0, y: -8 })],
			[570, shift({ rotate: 2, x: 3, y: -5 })],
			[765, shift({ rotate: -1, x: 1, y: 3 })],
			[900, REST],
		),
		track('head', [0, 0], [125, 3], [350, -6], [590, 3], [900, 0]),
		armTrack(
			'leftArm',
			[0, 0],
			[110, -7],
			[330, palm(79)],
			[555, palm(67)],
			[675, palm(73)],
			[900, 0],
		),
		armTrack(
			'rightArm',
			[0, 0],
			[140, 3],
			[360, palm(-63)],
			[560, palm(-56)],
			[670, palm(-60)],
			[900, 0],
		),
		track('tail', [0, 0], [340, 7], [620, -3], [900, 0]),
		track('fin', [0, 0], [340, -3], [620, 2], [900, 0]),
	],
};

// Arms sweep together while the hips shift against them.
const FLOSS_SEQUENCE: AnimationSequence = {
	name: 'floss',
	duration: 1200,
	tracks: [
		...stance(
			[0, shift({ rotate: 2, x: 9, y: 2 })],
			[150, shift({ rotate: -1, x: 0, y: 6 })],
			[300, shift({ rotate: -2, x: -9, y: 2 })],
			[450, shift({ rotate: 1, x: 0, y: 6 })],
			[600, shift({ rotate: 2, x: 9, y: 2 })],
			[750, shift({ rotate: -1, x: 0, y: 6 })],
			[900, shift({ rotate: -2, x: -9, y: 2 })],
			[1050, shift({ rotate: 1, x: 0, y: 6 })],
			[1200, shift({ rotate: 2, x: 9, y: 2 })],
		),
		track('leftArm', [0, 45], [310, -62], [600, 27], [910, -76], [1200, 45]),
		track('rightArm', [0, 34], [310, -41], [600, 46], [910, -30], [1200, 34]),
		track('head', [0, -3], [310, 3], [600, -3], [910, 3], [1200, -3]),
		track('tail', [0, 0], [165, 6], [465, -6], [765, 6], [1065, -6], [1200, 0]),
		track('fin', [0, 0], [165, -3], [465, 3], [765, -3], [1065, 3], [1200, 0]),
	],
};

const PUNCH_SEQUENCE: AnimationSequence = {
	name: 'punch',
	duration: 420,
	tracks: [
		...stance(
			[0, REST],
			[105, shift({ rotate: -2, x: -9, y: 5 }), pivotFoot({ rotate: -4, anchor: 'heel' })],
			[
				145,
				shift({ rotate: -2, x: -6, y: 4 }),
				REST,
				pivotFoot({ rotate: -2, anchor: 'heel', dx: 3, dy: -4 }),
			],
			[
				210,
				shift({ rotate: 2, x: 34, y: -3 }),
				pivotFoot({ rotate: 15, anchor: 'toe' }),
				shift({ x: 10, y: 0 }),
				'easeOut',
			],
			[
				250,
				shift({ rotate: 2, x: 31, y: -3 }),
				pivotFoot({ rotate: 14, anchor: 'toe' }),
				shift({ x: 10, y: 0 }),
			],
			[
				335,
				shift({ rotate: 1, x: 11, y: 2 }),
				pivotFoot({ rotate: 4, anchor: 'toe' }),
				shift({ x: 5, y: -5 }),
			],
			[420, REST],
		),
		track('head', [0, 0], [105, -2], [210, 2, 'easeOut'], [420, 0]),
		track(
			'rightArm',
			[0, REST],
			[65, shift({ rotate: -24, x: -4, y: 0 }), 'easeIn'],
			[105, { ...palm(-50), ...shift({ x: -8, y: 1 }) }, 'easeOut'],
			[145, { ...palm(-54), ...shift({ x: -6, y: 0 }) }],
			[210, { ...palm(-60), ...shift({ x: 8, y: 0 }) }, 'easeOut'],
			[235, { ...palm(-61), ...shift({ x: 7, y: 0 }) }],
			[308, { ...palm(-33), ...shift({ x: 1, y: 1 }) }, 'easeIn'],
			[366, shift({ rotate: -12, x: 0, y: 1 }), 'linear'],
			[420, REST, 'easeOut'],
		),
		track('leftArm', [0, 0], [105, 15], [210, -10], [420, 0]),
		track('tail', [0, 0], [210, 5], [420, 0]),
		track('fin', [0, 0], [210, -2.5], [420, 0]),
	],
};

type KickBeat = [
	at: number,
	hipX: number,
	hipY: number,
	swing: number,
	lift: number,
	support: PartPose,
	ease?: EasingName,
];
// Load onto the heel, push through the toe, then take a small recovery step.
// The striking foot clears the floor as the hips sink into the wind-up.
const KICK_BEATS: ReadonlyArray<KickBeat> = [
	[0, 0, 0, 0, 0, REST],
	[100, -6, 6, 7, 12, pivotFoot({ rotate: -3, anchor: 'heel' })],
	[150, -12, 9, 12, 22, pivotFoot({ rotate: -6, anchor: 'heel' })],
	[185, -8, 7, 7, 18, pivotFoot({ rotate: -3, anchor: 'heel' }), 'easeIn'],
	[220, 5, 3, -9, 10, pivotFoot({ rotate: 4, anchor: 'toe' }), 'linear'],
	[250, 18, -1, -28, 4, pivotFoot({ rotate: 12, anchor: 'toe' }), 'linear'],
	[280, 30, -5, -44, 0, pivotFoot({ rotate: 19, anchor: 'toe' }), 'linear'],
	[310, 34, -5, -43, 0, pivotFoot({ rotate: 22, anchor: 'toe' }), 'easeOut'],
	[345, 32, -1, -34, 1, pivotFoot({ rotate: 19, anchor: 'toe', dx: 5, dy: -3 }), 'easeIn'],
	[400, 23, 3, -18, 6, pivotFoot({ rotate: 11, anchor: 'toe', dx: 10, dy: -7 }), 'linear'],
	[455, 10, 2, -7, 4, pivotFoot({ rotate: 3, anchor: 'toe', dx: 4, dy: -2 }), 'linear'],
	[515, 2, 0, 0, 0, REST, 'easeOut'],
	[560, 0, 0, 0, 0, REST],
];
const KICK_SEQUENCE: AnimationSequence = {
	name: 'kick',
	duration: 560,
	tracks: [
		track(
			'body',
			...KICK_BEATS.map(([at, x, y, , , , ease]) => [at, shift({ x, y }), ease] as const),
		),
		track(
			'rightLeg',
			...KICK_BEATS.map(
				([at, , , angle, lift, , ease]) =>
					[at, pivotFoot({ rotate: angle, anchor: 'hip', dy: -lift }), ease] as const,
			),
		),
		track(
			'leftLeg',
			...KICK_BEATS.map(
				([at, x, y, , , support, ease]) =>
					[
						at,
						relativeFoot({ part: 'leftLeg', body: shift({ x, y }), foot: support }),
						ease,
					] as const,
			),
		),
		track('head', [0, 0], [150, -4], [280, 4, 'easeOut'], [400, 2], [560, 0]),
		track('leftArm', [0, 0], [150, -13], [280, 21, 'easeOut'], [400, 9], [560, 0]),
		track('rightArm', [0, 0], [150, -28], [280, -11], [400, -17], [560, 0]),
		track('tail', [0, 0], [150, -3], [280, 7], [560, 0]),
		track('fin', [0, 0], [150, 1.5], [280, -3.5], [560, 0]),
	],
};

// Sweep the near arm across the chest. The far arm opens on the wind-up
// and is still visible under the muzzle at contact.
const MELEE_SEQUENCE: AnimationSequence = {
	name: 'melee',
	duration: 520,
	tracks: [
		...stance(
			[0, REST],
			[145, shift({ rotate: -5, x: -10, y: 5 }), pivotFoot({ rotate: -5, anchor: 'heel' })],
			[
				260,
				shift({ rotate: 5, x: 25, y: -2 }),
				pivotFoot({ rotate: 14, anchor: 'toe' }),
				shift({ x: 6, y: 0 }),
				'easeOut',
			],
			[
				315,
				shift({ rotate: 6, x: 23, y: 3 }),
				pivotFoot({ rotate: 11, anchor: 'toe' }),
				shift({ x: 6, y: 0 }),
			],
			[520, REST],
		),
		track('head', [0, 0], [145, -4], [270, 5], [520, 0]),
		track(
			'leftArm',
			[0, 0],
			[140, 44],
			[205, -23, 'easeIn'],
			[260, -99, 'easeOut'],
			[310, -92],
			[520, 0],
		),
		armTrack('rightArm', [0, 0], [120, 12], [260, palm(-56)], [520, 0]),
		track('tail', [0, 0], [150, 6], [300, -5], [520, 0]),
		track('fin', [0, 0], [150, -3], [300, 3], [520, 0]),
	],
};

const HIT_SEQUENCE: AnimationSequence = {
	name: 'hit',
	duration: 320,
	tracks: [
		...stance(
			[0, REST],
			[
				90,
				shift({ rotate: -7, x: -16, y: 5 }),
				pivotFoot({ rotate: -7, anchor: 'heel' }),
				pivotFoot({ rotate: -4, anchor: 'heel' }),
				'easeOut',
			],
			[205, shift({ rotate: 2, x: 3, y: 3 })],
			[320, REST],
		),
		track('head', [0, 0], [115, -4, 'easeOut'], [225, 2], [320, 0]),
		track('leftArm', [0, 0], [105, 24, 'easeOut'], [235, -5], [320, 0]),
		track('rightArm', [0, 0], [105, -24, 'easeOut'], [235, 5], [320, 0]),
		track('tail', [0, 0], [120, -8], [320, 0]),
		track('fin', [0, 0], [120, 4], [320, 0]),
	],
};

const DOWN = shift({ rotate: 9, x: -12, y: 41 });
const DOWN_REAR = footPose({ rotate: -25, lift: 0 });
const DOWN_LEAD = footPose({ rotate: -32, lift: 0 });
const KNOCKDOWN_SEQUENCE: AnimationSequence = {
	name: 'knockdown',
	duration: 980,
	tracks: [
		...stance(
			[0, REST],
			[
				160,
				shift({ rotate: -9, x: -12, y: 6 }),
				pivotFoot({ rotate: -6, anchor: 'heel' }),
				pivotFoot({ rotate: -5, anchor: 'heel' }),
				'easeOut',
			],
			[
				395,
				shift({ rotate: -11, x: -18, y: -11 }),
				footPose({ rotate: -15, lift: 15 }),
				footPose({ rotate: -22, lift: 22 }),
			],
			[690, shift({ rotate: 11, x: -12, y: 44 }), DOWN_REAR, DOWN_LEAD, 'easeIn'],
			[805, shift({ rotate: 7, x: -12, y: 36 }), DOWN_REAR, DOWN_LEAD, 'easeOut'],
			[980, DOWN, DOWN_REAR, DOWN_LEAD],
		),
		track('head', [0, 0], [200, -5], [475, -3], [730, 10], [980, 6]),
		track('leftArm', [0, 0], [220, 46], [600, 58], [755, 28], [980, 34]),
		track('rightArm', [0, 0], [220, -39], [600, -46], [755, -20], [980, -26]),
		track('tail', [0, 0], [450, 8], [980, 4]),
		track('fin', [0, 0], [450, -4], [980, -2]),
	],
};

const REVIVE_SEQUENCE: AnimationSequence = {
	name: 'revive',
	duration: 1200,
	tracks: [
		...stance(
			[0, DOWN, DOWN_REAR, DOWN_LEAD],
			[230, shift({ rotate: 12, x: -5, y: 44 }), DOWN_REAR, DOWN_LEAD],
			[500, LOW],
			[840, shift({ rotate: -2, x: 1, y: -4 })],
			[1200, REST],
		),
		track('head', [0, 6], [235, 8], [520, -2], [865, -4], [1200, 0]),
		track('leftArm', [0, 34], [275, -20], [525, 18], [890, 8], [1200, 0]),
		track('rightArm', [0, -26], [275, -40], [525, -12], [890, -6], [1200, 0]),
		track('tail', [0, 4], [465, -4], [1200, 0]),
		track('fin', [0, -2], [500, 2], [1200, 0]),
	],
};

const DEATH_DURATION = 1150;

// Pitch forward and rebound slightly on contact before settling.
const DEATH_SEQUENCE: AnimationSequence = {
	name: 'death',
	shadow: 'projected',
	duration: DEATH_DURATION,
	tracks: [
		track(
			'body',
			[0, REST],
			[205, shift({ rotate: 8, x: 2, y: -6 })],
			[630, shift({ rotate: 48, x: 16, y: -52 }), 'easeIn'],
			[850, shift({ rotate: 68, x: 20, y: -42 }), 'linear'],
			[985, shift({ rotate: 62, x: 18, y: -48 }), 'easeOut'],
			[DEATH_DURATION, shift({ rotate: 64, x: 18, y: -34 })],
		),
		track(
			'head',
			[0, REST],
			[205, shift({ rotate: -3, x: 0, y: 3 })],
			[630, shift({ rotate: 4, x: 0, y: 6 })],
			[850, shift({ rotate: 7, x: 0, y: 8 })],
			[DEATH_DURATION, shift({ rotate: 6, x: 0, y: 7 })],
		),
		track(
			'leftLeg',
			[0, REST],
			[515, shift({ rotate: -18, x: -5, y: 6 })],
			[850, shift({ rotate: -42, x: -10, y: 10 })],
			[DEATH_DURATION, shift({ rotate: -38, x: -9, y: 10 })],
		),
		track(
			'rightLeg',
			[0, REST],
			[515, shift({ rotate: -18, x: -23, y: 15 })],
			[850, shift({ rotate: -42, x: -43, y: 45 })],
			[DEATH_DURATION, shift({ rotate: -38, x: -41, y: 39 })],
		),
		track('leftArm', [0, 0], [400, 24], [745, 58], [DEATH_DURATION, 50]),
		track('rightArm', [0, 0], [400, -24], [745, -58], [DEATH_DURATION, -50]),
		track(
			'tail',
			[0, 0],
			[690, shift({ rotate: 8, x: 8, y: 0 })],
			[DEATH_DURATION, shift({ rotate: 6, x: 8, y: 0 })],
		),
		track('fin', [0, 0], [690, -4], [DEATH_DURATION, -3]),
	],
};

// Fall backwards. The legs fold away as the upper back reaches the ground.
// Keep the tail tucked against the body on the shark.
const DEATH2_SEQUENCE: AnimationSequence = {
	name: 'death2',
	shadow: 'projected',
	duration: DEATH_DURATION,
	tracks: [
		track(
			'body',
			[0, REST],
			[180, shift({ rotate: -9, x: -7, y: 4 }), 'easeOut'],
			[425, shift({ rotate: -38, x: -6, y: 38 }), 'easeIn'],
			[705, shift({ rotate: -89, x: 44, y: 155 }), 'easeIn'],
			[830, shift({ rotate: -79, x: 39, y: 133 }), 'easeOut'],
			[985, shift({ rotate: -86, x: 42, y: 152 }), 'easeIn'],
			[DEATH_DURATION, shift({ rotate: -85, x: 42, y: 152 })],
		),
		track('head', [0, 0], [205, 5], [480, 7], [750, -7], [900, 3], [DEATH_DURATION, -2]),
		track(
			'leftLeg',
			[0, REST],
			[185, pivotFoot({ rotate: 7, anchor: 'hip' })],
			[470, pivotFoot({ rotate: 12, anchor: 'hip' })],
			[725, pivotFoot({ rotate: -20, anchor: 'hip' })],
			[890, pivotFoot({ rotate: -9, anchor: 'hip' })],
			[DEATH_DURATION, pivotFoot({ rotate: 1, anchor: 'hip' })],
		),
		track(
			'rightLeg',
			[0, REST],
			[210, pivotFoot({ rotate: -12, anchor: 'hip' })],
			[660, pivotFoot({ rotate: -26, anchor: 'hip' })],
			[865, pivotFoot({ rotate: -13, anchor: 'hip' })],
			[DEATH_DURATION, pivotFoot({ rotate: 9, anchor: 'hip' })],
		),
		track('leftArm', [0, 0], [375, 35], [640, 12], [800, -24], [DEATH_DURATION, -12]),
		track('rightArm', [0, 0], [360, -46], [695, -24], [900, -15], [DEATH_DURATION, -9]),
		track('tail', [0, 0], [370, 15], [565, 42], [705, 52], [850, 45], [DEATH_DURATION, 48]),
		track('fin', [0, 0], [420, 7], [670, 41], [830, 31], [DEATH_DURATION, 38]),
	],
};

// Collapse onto the haunches, then let the head and arms sag.
const DEATH3_SEQUENCE: AnimationSequence = {
	name: 'death3',
	shadow: 'projected',
	duration: DEATH_DURATION,
	tracks: [
		...stance(
			[0, REST],
			[
				160,
				shift({ rotate: -5, x: -6, y: 7 }),
				pivotFoot({ rotate: -3, anchor: 'heel' }),
				pivotFoot({ rotate: -4, anchor: 'heel' }),
			],
			[
				350,
				shift({ rotate: -8, x: -9, y: -5 }),
				footPose({ rotate: -9, lift: 9 }),
				footPose({ rotate: -16, lift: 14 }),
			],
			[615, shift({ rotate: 7, x: -12, y: 45 }), DOWN_REAR, DOWN_LEAD, 'easeIn'],
			[745, shift({ rotate: 4, x: -12, y: 39 }), DOWN_REAR, DOWN_LEAD, 'easeOut'],
			[965, shift({ rotate: 14, x: -12, y: 44 }), DOWN_REAR, DOWN_LEAD],
			[DEATH_DURATION, shift({ rotate: 13, x: -12, y: 43 }), DOWN_REAR, DOWN_LEAD],
		),
		track(
			'head',
			[0, 0],
			[180, -4],
			[470, -8],
			[650, 8],
			[780, 2],
			[1020, shift({ rotate: 20, x: 1, y: 6 })],
			[DEATH_DURATION, shift({ rotate: 18, x: 1, y: 5 })],
		),
		track('leftArm', [0, 0], [330, 56], [670, 33], [820, 12], [DEATH_DURATION, 5]),
		track('rightArm', [0, 0], [365, -47], [660, -28], [840, -11], [DEATH_DURATION, -3]),
		track('tail', [0, 0], [460, 9], [690, -3], [DEATH_DURATION, 7]),
		track('fin', [0, 0], [330, -6], [670, 4], [DEATH_DURATION, -3]),
	],
};

export const BATTLE_ROYALE_PRESETS = {
	run: RUN_SEQUENCE,
	sprint: SPRINT_SEQUENCE,
	crouch: CROUCH_SEQUENCE,
	crouchWalk: CROUCH_WALK_SEQUENCE,
	slide: SLIDE_SEQUENCE,
	ourah: OURAH_SEQUENCE,
	showing: SHOWING_SEQUENCE,
	victory: VICTORY_SEQUENCE,
	floss: FLOSS_SEQUENCE,
	punch: PUNCH_SEQUENCE,
	kick: KICK_SEQUENCE,
	melee: MELEE_SEQUENCE,
	hit: HIT_SEQUENCE,
	knockdown: KNOCKDOWN_SEQUENCE,
	revive: REVIVE_SEQUENCE,
	death: DEATH_SEQUENCE,
	death2: DEATH2_SEQUENCE,
	death3: DEATH3_SEQUENCE,
} satisfies AnimationPresetCatalogue;
