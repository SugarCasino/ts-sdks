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
import { offset, palm, track } from './track.ts';

const RUN_SEQUENCE = defineStride('run', 900, {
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

const SPRINT_SEQUENCE = defineStride('sprint', 700, {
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

const CROUCH_WALK_SEQUENCE = defineStride('crouchWalk', 1200, {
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

type Leg = 'leftLeg' | 'rightLeg';
type Stance = [at: number, torso: PartPose, rear?: PartPose, lead?: PartPose, ease?: EasingName];
const REST: PartPose = { rotate: 0, ...offset(0) };

function lean(rotate: number, x: number, y: number): PartPose {
	return { rotate, ...offset(y, x) };
}

// Support feet are authored relative to the stage. Each track uses the same
// timing so the legs counter the torso's dip and roll through contact.
function stance(...beats: Array<Stance>): Array<AnimationTrack> {
	const leg = (part: Leg) =>
		track(
			part,
			...beats.map(
				([at, body, rear = REST, lead = REST, ease]) =>
					[at, relativeFoot(part, body, part === 'leftLeg' ? rear : lead), ease] as const,
			),
		);
	return [
		track('body', ...beats.map(([at, body, , , ease]) => [at, body, ease] as const)),
		leg('leftLeg'),
		leg('rightLeg'),
	];
}

const LOW = lean(4, 5, 20);
const CROUCH_SEQUENCE: AnimationSequence = {
	name: 'crouch',
	duration: 1000,
	tracks: [
		...stance([0, LOW], [520, lean(5, 6, 23)], [1000, LOW]),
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
			[95, lean(5, -3, 10)],
			[250, lean(-10, 23, 34), footPose(-6, 0), footPose(-29, 2), 'easeOut'],
			[425, lean(-6, 28, 31), footPose(-5, 0), footPose(-24, 0)],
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
			[135, lean(3, -4, 9)],
			[330, lean(-3, 3, -7)],
			[530, lean(1, 1, 2)],
			[680, lean(-1, 2, -3)],
			[900, REST],
		),
		track('head', [0, 0], [145, 3], [345, -6], [560, 2], [720, -3], [900, 0]),
		track(
			'leftArm',
			[0, 0],
			[135, -18],
			[230, palm(22), 'easeIn'],
			[325, palm(62), 'easeOut'],
			[520, palm(40)],
			[665, palm(56)],
			[780, 28, 'easeIn'],
			[900, 0, 'easeOut'],
		),
		track(
			'rightArm',
			[0, 0],
			[135, 12],
			[230, palm(-20), 'easeIn'],
			[325, palm(-52), 'easeOut'],
			[520, palm(-33)],
			[665, palm(-44)],
			[780, -22, 'easeIn'],
			[900, 0, 'easeOut'],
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
			[125, lean(-1, -5, 2)],
			[340, lean(2, 12, -2), pivotFoot(6, 'toe')],
			[625, lean(1, 9, 0), pivotFoot(4, 'toe')],
			[950, REST],
		),
		track('head', [0, 0], [190, -4], [360, 3], [620, 1], [950, 0]),
		track(
			'rightArm',
			[0, 0],
			[110, 7],
			[220, palm(-29), 'easeIn'],
			[330, palm(-65), 'easeOut'],
			[490, palm(-57)],
			[650, palm(-61)],
			[800, -30, 'easeIn'],
			[950, 0, 'easeOut'],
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
			[120, lean(1, -2, 7)],
			[310, lean(-3, 0, -8)],
			[570, lean(2, 3, -5)],
			[765, lean(-1, 1, 3)],
			[900, REST],
		),
		track('head', [0, 0], [125, 3], [350, -6], [590, 3], [900, 0]),
		track(
			'leftArm',
			[0, 0],
			[110, -7],
			[220, palm(36), 'easeIn'],
			[330, palm(79), 'easeOut'],
			[555, palm(67)],
			[675, palm(73)],
			[790, 36, 'easeIn'],
			[900, 0, 'easeOut'],
		),
		track(
			'rightArm',
			[0, 0],
			[140, 3],
			[250, palm(-30), 'easeIn'],
			[360, palm(-63), 'easeOut'],
			[560, palm(-56)],
			[670, palm(-60)],
			[785, -30, 'easeIn'],
			[900, 0, 'easeOut'],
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
			[0, lean(2, 9, 2)],
			[150, lean(-1, 0, 6)],
			[300, lean(-2, -9, 2)],
			[450, lean(1, 0, 6)],
			[600, lean(2, 9, 2)],
			[750, lean(-1, 0, 6)],
			[900, lean(-2, -9, 2)],
			[1050, lean(1, 0, 6)],
			[1200, lean(2, 9, 2)],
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
			[105, lean(-2, -9, 5), pivotFoot(-4, 'heel')],
			[145, lean(-2, -6, 4), REST, pivotFoot(-2, 'heel', 3, -4)],
			[210, lean(2, 34, -3), pivotFoot(15, 'toe'), offset(0, 10), 'easeOut'],
			[250, lean(2, 31, -3), pivotFoot(14, 'toe'), offset(0, 10)],
			[335, lean(1, 11, 2), pivotFoot(4, 'toe'), offset(-5, 5)],
			[420, REST],
		),
		track('head', [0, 0], [105, -2], [210, 2, 'easeOut'], [420, 0]),
		track(
			'rightArm',
			[0, REST],
			[65, lean(-24, -4, 0), 'easeIn'],
			[105, { ...palm(-50), ...offset(1, -8) }, 'easeOut'],
			[145, { ...palm(-54), ...offset(0, -6) }],
			[210, { ...palm(-60), ...offset(0, 8) }, 'easeOut'],
			[235, { ...palm(-61), ...offset(0, 7) }],
			[308, { ...palm(-33), ...offset(1, 1) }, 'easeIn'],
			[366, lean(-12, 0, 1), 'linear'],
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
	[100, -6, 6, 7, 12, pivotFoot(-3, 'heel')],
	[150, -12, 9, 12, 22, pivotFoot(-6, 'heel')],
	[185, -8, 7, 7, 18, pivotFoot(-3, 'heel'), 'easeIn'],
	[220, 5, 3, -9, 10, pivotFoot(4, 'toe'), 'linear'],
	[250, 18, -1, -28, 4, pivotFoot(12, 'toe'), 'linear'],
	[280, 30, -5, -44, 0, pivotFoot(19, 'toe'), 'linear'],
	[310, 34, -5, -43, 0, pivotFoot(22, 'toe'), 'easeOut'],
	[345, 32, -1, -34, 1, pivotFoot(19, 'toe', 5, -3), 'easeIn'],
	[400, 23, 3, -18, 6, pivotFoot(11, 'toe', 10, -7), 'linear'],
	[455, 10, 2, -7, 4, pivotFoot(3, 'toe', 4, -2), 'linear'],
	[515, 2, 0, 0, 0, REST, 'easeOut'],
	[560, 0, 0, 0, 0, REST],
];
const KICK_SEQUENCE: AnimationSequence = {
	name: 'kick',
	duration: 560,
	tracks: [
		track('body', ...KICK_BEATS.map(([at, x, y, , , , ease]) => [at, offset(y, x), ease] as const)),
		track(
			'rightLeg',
			...KICK_BEATS.map(
				([at, , , angle, lift, , ease]) => [at, pivotFoot(angle, 'hip', 0, -lift), ease] as const,
			),
		),
		track(
			'leftLeg',
			...KICK_BEATS.map(
				([at, x, y, , , support, ease]) =>
					[at, relativeFoot('leftLeg', offset(y, x), support), ease] as const,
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
			[145, lean(-5, -10, 5), pivotFoot(-5, 'heel')],
			[260, lean(5, 25, -2), pivotFoot(14, 'toe'), offset(0, 6), 'easeOut'],
			[315, lean(6, 23, 3), pivotFoot(11, 'toe'), offset(0, 6)],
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
		track(
			'rightArm',
			[0, 0],
			[120, 12],
			[190, palm(-22), 'easeIn'],
			[260, palm(-56), 'easeOut'],
			[345, -28, 'easeIn'],
			[520, 0, 'easeOut'],
		),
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
			[90, lean(-7, -16, 5), pivotFoot(-7, 'heel'), pivotFoot(-4, 'heel'), 'easeOut'],
			[205, lean(2, 3, 3)],
			[320, REST],
		),
		track('head', [0, 0], [115, -4, 'easeOut'], [225, 2], [320, 0]),
		track('leftArm', [0, 0], [105, 24, 'easeOut'], [235, -5], [320, 0]),
		track('rightArm', [0, 0], [105, -24, 'easeOut'], [235, 5], [320, 0]),
		track('tail', [0, 0], [120, -8], [320, 0]),
		track('fin', [0, 0], [120, 4], [320, 0]),
	],
};

const DOWN = lean(9, -12, 41);
const DOWN_REAR = footPose(-25, 0);
const DOWN_LEAD = footPose(-32, 0);
const KNOCKDOWN_SEQUENCE: AnimationSequence = {
	name: 'knockdown',
	duration: 980,
	tracks: [
		...stance(
			[0, REST],
			[160, lean(-9, -12, 6), pivotFoot(-6, 'heel'), pivotFoot(-5, 'heel'), 'easeOut'],
			[395, lean(-11, -18, -11), footPose(-15, 15), footPose(-22, 22)],
			[690, lean(11, -12, 44), DOWN_REAR, DOWN_LEAD, 'easeIn'],
			[805, lean(7, -12, 36), DOWN_REAR, DOWN_LEAD, 'easeOut'],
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
			[230, lean(12, -5, 44), DOWN_REAR, DOWN_LEAD],
			[500, LOW],
			[840, lean(-2, 1, -4)],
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
			[205, lean(8, 2, -6)],
			[630, lean(48, 16, -52), 'easeIn'],
			[850, lean(68, 20, -42), 'linear'],
			[985, lean(62, 18, -48), 'easeOut'],
			[DEATH_DURATION, lean(64, 18, -34)],
		),
		track(
			'head',
			[0, REST],
			[205, lean(-3, 0, 3)],
			[630, lean(4, 0, 6)],
			[850, lean(7, 0, 8)],
			[DEATH_DURATION, lean(6, 0, 7)],
		),
		track(
			'leftLeg',
			[0, REST],
			[515, lean(-18, -5, 6)],
			[850, lean(-42, -10, 10)],
			[DEATH_DURATION, lean(-38, -9, 10)],
		),
		track(
			'rightLeg',
			[0, REST],
			[515, lean(-18, -23, 15)],
			[850, lean(-42, -43, 45)],
			[DEATH_DURATION, lean(-38, -41, 39)],
		),
		track('leftArm', [0, 0], [400, 24], [745, 58], [DEATH_DURATION, 50]),
		track('rightArm', [0, 0], [400, -24], [745, -58], [DEATH_DURATION, -50]),
		track('tail', [0, 0], [690, lean(8, 8, 0)], [DEATH_DURATION, lean(6, 8, 0)]),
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
			[180, lean(-9, -7, 4), 'easeOut'],
			[425, lean(-38, -6, 38), 'easeIn'],
			[705, lean(-89, 44, 155), 'easeIn'],
			[830, lean(-79, 39, 133), 'easeOut'],
			[985, lean(-86, 42, 152), 'easeIn'],
			[DEATH_DURATION, lean(-85, 42, 152)],
		),
		track('head', [0, 0], [205, 5], [480, 7], [750, -7], [900, 3], [DEATH_DURATION, -2]),
		track(
			'leftLeg',
			[0, REST],
			[185, pivotFoot(7, 'hip')],
			[470, pivotFoot(12, 'hip')],
			[725, pivotFoot(-20, 'hip')],
			[890, pivotFoot(-9, 'hip')],
			[DEATH_DURATION, pivotFoot(1, 'hip')],
		),
		track(
			'rightLeg',
			[0, REST],
			[210, pivotFoot(-12, 'hip')],
			[660, pivotFoot(-26, 'hip')],
			[865, pivotFoot(-13, 'hip')],
			[DEATH_DURATION, pivotFoot(9, 'hip')],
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
			[160, lean(-5, -6, 7), pivotFoot(-3, 'heel'), pivotFoot(-4, 'heel')],
			[350, lean(-8, -9, -5), footPose(-9, 9), footPose(-16, 14)],
			[615, lean(7, -12, 45), DOWN_REAR, DOWN_LEAD, 'easeIn'],
			[745, lean(4, -12, 39), DOWN_REAR, DOWN_LEAD, 'easeOut'],
			[965, lean(14, -12, 44), DOWN_REAR, DOWN_LEAD],
			[DEATH_DURATION, lean(13, -12, 43), DOWN_REAR, DOWN_LEAD],
		),
		track(
			'head',
			[0, 0],
			[180, -4],
			[470, -8],
			[650, 8],
			[780, 2],
			[1020, lean(20, 1, 6)],
			[DEATH_DURATION, lean(18, 1, 5)],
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
