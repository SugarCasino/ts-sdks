// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type {
	AnimationPresetCatalogue,
	AnimationSequence,
	AnimationTrack,
} from '../../types/animation.type.js';
import { combineSequences } from './combine-sequences.ts';
import { defineStride, footPose, type GaitProfile } from './gait.ts';
import { type ArmPart, armTrack, type LegPart, palm, shift, track } from './track.ts';

const WALK_PROFILE: GaitProfile = {
	// Touch down, transfer weight, push off, and clear the ground on the return.
	steps: [
		[-8, 0],
		[-5, 0],
		[-1, 0],
		[4, 0],
		[8, 0],
		[7, 9],
		[1, 14],
		[-6, 8],
	],
	armSwing: 10,
	lean: 0,
	bob: 2,
};
const WALK_SEQUENCE = defineStride({ name: 'walk', duration: 1200, ...WALK_PROFILE });
const WALK_LITE_SEQUENCE = defineStride({
	name: 'walkLite',
	duration: 600,
	...WALK_PROFILE,
	legsAndHeadOnly: true,
});

// The two shuffles alternate the support foot. Both boots keep their native orientation.
const SHUFFLE_X = [-9, -6.75, 0, 6.75, 9, 6.75, 0, -6.75, -9];

function shuffleTrack(part: 'body' | LegPart): AnimationTrack {
	const side = part === 'leftLeg' ? -1 : 1;
	const step = side === 1 ? 1 : 3;
	const footX = [-9, side === 1 ? 0 : -9, side * 9, side === 1 ? 9 : 0, 9];
	return {
		part,
		keyframes: SHUFFLE_X.map((x, index) => {
			const phase = Math.min(index, 8 - index);
			const lift = phase === step ? 9 : 0;
			return {
				at: index * 122.5,
				pose:
					part === 'body'
						? shift({ x, y: 5 })
						: shift({ x: footX[phase]! - x + side * 8, y: -5 - lift }),
				ease: 'linear',
			};
		}),
	};
}

const GOALKEEPER_CRAB_SEQUENCE: AnimationSequence = {
	name: 'goalkeeperCrab',
	duration: 980,
	tracks: [
		track('leftArm', [0, 33], [245, 26], [490, 30], [735, 25], [980, 33]),
		track('rightArm', [0, -30], [245, -25], [490, -33], [735, -26], [980, -30]),
		shuffleTrack('leftLeg'),
		shuffleTrack('rightLeg'),
		shuffleTrack('body'),
		track('head', [0, -1.5], [450, 1.5], [980, -1.5]),
		track('tail', [0, 2], [550, -2], [980, 2]),
	],
};

type CheerArm = { part: ArmPart; duration: number; peak: number; second: number };

// The shoulder stays fixed throughout the arc.
function cheerArm({ part, duration, peak, second }: CheerArm): AnimationTrack {
	const side = part === 'leftArm' ? 1 : -1;
	return armTrack(
		part,
		[0, 0],
		[duration * 0.1, -4 * side],
		[duration * 0.3, palm(peak * side)],
		[duration * 0.5, palm(28 * side)],
		[duration * 0.7, palm(second * side)],
		[duration, 0],
	);
}

type Cheer = {
	name: 'celebrate' | 'jackpot';
	duration: number;
	firstHeight: number;
	secondHeight: number;
};

function cheer({ name, duration, firstHeight, secondHeight }: Cheer): AnimationSequence {
	const grand = name === 'jackpot';
	const body = track(
		'body',
		[0, shift({ y: 0 })],
		[duration * 0.1, shift({ y: 5 })],
		[duration * 0.3, shift({ y: -firstHeight }), 'easeOut'],
		[duration * 0.5, shift({ y: 5 }), 'easeIn'],
		[duration * 0.7, shift({ y: -secondHeight }), 'easeOut'],
		[duration * 0.9, shift({ y: 4 }), 'easeIn'],
		[duration, shift({ y: 0 })],
	);
	const leg = (part: LegPart) => {
		const side = part === 'leftLeg' ? 1 : -1;
		return track(
			part,
			[0, shift({ y: 0 })],
			[duration * 0.1, shift({ y: -5 })],
			[duration * 0.3, side * 6],
			[duration * 0.5, shift({ y: -5 })],
			[duration * 0.7, side * 5],
			[duration * 0.9, shift({ y: -4 })],
			[duration, shift({ y: 0 })],
		);
	};
	return {
		name,
		duration,
		shadow: 'airborne',
		tracks: [
			body,
			leg('leftLeg'),
			leg('rightLeg'),
			cheerArm({ part: 'leftArm', duration, peak: grand ? 78 : 68, second: grand ? 66 : 62 }),
			cheerArm({ part: 'rightArm', duration, peak: grand ? 64 : 60, second: grand ? 56 : 54 }),
			track(
				'head',
				[0, 0],
				[duration * 0.12, 2],
				[duration * 0.32, grand ? -6 : -4],
				[duration * 0.52, 3],
				[duration * 0.72, -4],
				[duration * 0.92, 1],
				[duration, 0],
			),
			track(
				'tail',
				[0, 0],
				[duration * 0.35, 6],
				[duration * 0.55, -4],
				[duration * 0.75, 4],
				[duration, 0],
			),
			track(
				'fin',
				[0, 0],
				[duration * 0.35, -2],
				[duration * 0.55, 2],
				[duration * 0.75, -2],
				[duration, 0],
			),
		],
	};
}

const CELEBRATE_SEQUENCE = cheer({
	name: 'celebrate',
	duration: 900,
	firstHeight: 18,
	secondHeight: 16,
});
const JACKPOT_SEQUENCE = cheer({
	name: 'jackpot',
	duration: 1300,
	firstHeight: 30,
	secondHeight: 18,
});

const SLOT_PULL_SEQUENCE: AnimationSequence = {
	name: 'slotPull',
	duration: 900,
	tracks: [
		armTrack('rightArm', [0, 0], [300, palm(-60)], [370, palm(-60)], [650, -6], [900, 0]),
		track('body', [0, 0], [300, -1], [630, 2], [900, 0]),
		track('head', [0, 0], [260, -3], [680, 4], [900, 0]),
		track('leftArm', [0, 0], [340, -7], [650, 9], [900, 0]),
		track('tail', [0, 0], [400, 3], [700, -3], [900, 0]),
	],
};

const SUSPENSE_SEQUENCE: AnimationSequence = {
	name: 'suspense',
	duration: 1100,
	tracks: [
		track('body', [0, 0], [220, -2], [440, 2], [660, -1.5], [880, 1.5], [1100, 0]),
		track('head', [0, 0], [260, -3], [480, 3], [700, -2], [920, 2], [1100, 0]),
		track('leftArm', [0, 0], [330, -6], [660, 3], [1100, 0]),
		track('rightArm', [0, 0], [330, 6], [660, -3], [1100, 0]),
		track('tail', [0, 0], [330, 2.5], [660, -2.5], [1100, 0]),
	],
};

const JUMP_SEQUENCE: AnimationSequence = {
	name: 'jump',
	duration: 900,
	shadow: 'airborne',
	tracks: [
		track(
			'body',
			[0, shift({ y: 0 })],
			[170, shift({ y: 8 })],
			[420, shift({ y: -26 }), 'easeOut'],
			[670, shift({ y: 8 }), 'easeIn'],
			[900, shift({ y: 0 })],
		),
		track('head', [0, 0], [180, 3], [440, -5], [700, 3], [900, 0]),
		track('leftArm', [0, 0], [150, -10], [395, 34], [700, -7], [900, 0]),
		track('rightArm', [0, 0], [150, 10], [395, -34], [700, 7], [900, 0]),
		track(
			'leftLeg',
			[0, shift({ y: 0 })],
			[170, shift({ y: -8 })],
			[420, 7],
			[670, shift({ y: -8 })],
			[900, shift({ y: 0 })],
		),
		track(
			'rightLeg',
			[0, shift({ y: 0 })],
			[170, shift({ y: -8 })],
			[420, -7],
			[670, shift({ y: -8 })],
			[900, shift({ y: 0 })],
		),
		track('tail', [0, 0], [200, 3], [470, -6], [720, 4], [900, 0]),
	],
};

const SIT_DURATION = 1100;
const STAND_DURATION = 1000;

// Match the seated pose at both boundaries. The hips drop as the feet swing forward.
function seatLeg({ part, rise }: { part: LegPart; rise: boolean }): AnimationTrack {
	const rest = footPose({ rotate: 0, lift: 0 });
	const seated = footPose({ rotate: -30, lift: 34 });
	return rise
		? track(
				part,
				[0, seated],
				[180, footPose({ rotate: -32, lift: 36 })],
				[740, footPose({ rotate: 0, lift: -2 })],
				[STAND_DURATION, rest],
			)
		: track(
				part,
				[0, rest],
				[180, footPose({ rotate: 0, lift: 2 })],
				[800, footPose({ rotate: -32, lift: 36 })],
				[SIT_DURATION, seated],
			);
}

const SIT_SEQUENCE: AnimationSequence = {
	name: 'sit',
	duration: SIT_DURATION,
	tracks: [
		track(
			'body',
			[0, shift({ y: 0 })],
			[180, shift({ y: 2 })],
			[800, shift({ y: 36 })],
			[SIT_DURATION, shift({ y: 34 })],
		),
		track('head', [0, 0], [200, 3], [740, 6], [SIT_DURATION, 4]),
		seatLeg({ part: 'leftLeg', rise: false }),
		seatLeg({ part: 'rightLeg', rise: false }),
		track('leftArm', [0, 0], [580, 19], [SIT_DURATION, 12]),
		track('rightArm', [0, 0], [580, -18], [SIT_DURATION, -8]),
	],
};

const STAND_SEQUENCE: AnimationSequence = {
	name: 'standUp',
	duration: STAND_DURATION,
	tracks: [
		track(
			'body',
			[0, shift({ y: 34 })],
			[180, shift({ y: 36 })],
			[740, shift({ y: -2 })],
			[STAND_DURATION, shift({ y: 0 })],
		),
		track('head', [0, 4], [210, 7], [760, -2], [STAND_DURATION, 0]),
		seatLeg({ part: 'leftLeg', rise: true }),
		seatLeg({ part: 'rightLeg', rise: true }),
		track('leftArm', [0, 12], [220, -6], [680, 7], [STAND_DURATION, 0]),
		track('rightArm', [0, -8], [220, 6], [680, -7], [STAND_DURATION, 0]),
	],
};

const RELAXED_SIT_SEQUENCE = combineSequences({
	name: 'sitRelaxed',
	items: [{ sequence: SIT_SEQUENCE, hold: 2100 }, { sequence: STAND_SEQUENCE }],
});

const IDLE_SEQUENCE: AnimationSequence = {
	name: 'idle',
	duration: 1000,
	tracks: [
		track('body', [0, shift({ y: 0 })], [460, shift({ y: -2 })], [1000, shift({ y: 0 })]),
		track('leftLeg', [0, shift({ y: 0 })], [460, shift({ y: 2 })], [1000, shift({ y: 0 })]),
		track('rightLeg', [0, shift({ y: 0 })], [460, shift({ y: 2 })], [1000, shift({ y: 0 })]),
		track('head', [0, 0], [510, 0.7], [1000, 0]),
		track('tail', [0, 0], [580, -2], [1000, 0]),
		track('leftArm', [0, 0], [540, 2], [1000, 0]),
		track('rightArm', [0, 0], [540, -2], [1000, 0]),
	],
};

// The microphone grip has its own artwork registration. Keep the elbow close
// while the head and microphone move on slightly different beats.
const TALK_MICROPHONE_SEQUENCE: AnimationSequence = {
	name: 'talkMicrophone',
	duration: 1280,
	tracks: [
		track(
			'leftArm',
			[0, { rotate: -50, ...shift({ x: -4, y: 26 }) }],
			[220, { rotate: -56, ...shift({ x: -2, y: 20 }) }],
			[920, { rotate: -46, ...shift({ x: -5, y: 30 }) }],
			[1280, { rotate: -50, ...shift({ x: -4, y: 26 }) }],
		),
		track('rightArm', [0, 1], [640, -3], [1280, 1]),
		track('body', [0, 0], [560, -1.2], [920, 0.8], [1280, 0]),
		track('head', [0, -0.5], [360, 2.5], [760, -2], [1280, -0.5]),
		track('tail', [0, 1], [680, -2], [1280, 1]),
	],
};

// In a single walking pass, ease away from rest and bring the feet together
// before the jump. Keep the cyclic contact poses in the standalone walk.
const WALK_ONCE: AnimationSequence = {
	duration: WALK_SEQUENCE.duration,
	tracks: WALK_SEQUENCE.tracks.map(({ part, keyframes }) => ({
		part,
		keyframes: [
			{ at: 0, pose: {}, ease: 'easeInOut' },
			...keyframes.slice(1, -1),
			{ at: WALK_SEQUENCE.duration, pose: {}, ease: 'easeInOut' },
		],
	})),
};

const SHOWCASE_SEQUENCE: AnimationSequence = {
	shadow: 'airborne',
	...combineSequences({
		name: 'walkJumpSit',
		items: [
			{ sequence: WALK_ONCE },
			{ sequence: JUMP_SEQUENCE, hold: 120 },
			{ sequence: SIT_SEQUENCE, hold: 200 },
			{ sequence: STAND_SEQUENCE },
			{ sequence: IDLE_SEQUENCE },
		],
	}),
};

export const CORE_PRESET_SEQUENCES = {
	walk: WALK_SEQUENCE,
	walkLite: WALK_LITE_SEQUENCE,
	goalkeeperCrab: GOALKEEPER_CRAB_SEQUENCE,
	celebrate: CELEBRATE_SEQUENCE,
	jackpot: JACKPOT_SEQUENCE,
	slotPull: SLOT_PULL_SEQUENCE,
	suspense: SUSPENSE_SEQUENCE,
	jump: JUMP_SEQUENCE,
	sit: SIT_SEQUENCE,
	sitRelaxed: RELAXED_SIT_SEQUENCE,
	stand: STAND_SEQUENCE,
	idle: IDLE_SEQUENCE,
	talkMicrophone: TALK_MICROPHONE_SEQUENCE,
	walkJumpSit: SHOWCASE_SEQUENCE,
} satisfies AnimationPresetCatalogue;
