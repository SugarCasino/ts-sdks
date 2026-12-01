// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type {
	AnimationKeyframe,
	AnimationPart,
	AnimationPresetCatalogue,
	AnimationSequence,
} from '../../types/animation.type.js';

type SequenceWithHold = {
	sequence: AnimationSequence;
	hold?: number;
};

const WALK_DURATION = 1200;

const WALK_SEQUENCE: AnimationSequence = {
	name: 'walk',
	duration: WALK_DURATION,
	tracks: [
		{
			part: 'leftArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 12, translate: { x: 6, y: -3 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION / 2,
					pose: { rotate: -12, translate: { x: -6, y: 2 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION,
					pose: { rotate: 12, translate: { x: 6, y: -3 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'rightArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -12, translate: { x: -6, y: -3 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION / 2,
					pose: { rotate: 12, translate: { x: 6, y: 2 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION,
					pose: { rotate: -12, translate: { x: -6, y: -3 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'leftLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -8, translate: { x: -6, y: 3 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION / 2,
					pose: { rotate: 8, translate: { x: 6, y: -4 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION,
					pose: { rotate: -8, translate: { x: -6, y: 3 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'rightLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 8, translate: { x: 6, y: -4 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION / 2,
					pose: { rotate: -8, translate: { x: -6, y: 3 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION,
					pose: { rotate: 8, translate: { x: 6, y: -4 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'tail',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 2, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION / 2,
					pose: { rotate: -2, translate: { x: 0, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION,
					pose: { rotate: 2, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'fin',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -1.5, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION / 2,
					pose: { rotate: 1.5, translate: { x: 0, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION,
					pose: { rotate: -1.5, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'head',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 1, translate: { x: 0, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION / 2,
					pose: { rotate: -1, translate: { x: 0, y: -3 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION,
					pose: { rotate: 1, translate: { x: 0, y: 0 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'body',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -0.6, translate: { x: 0, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION / 2,
					pose: { rotate: 0.6, translate: { x: 0, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: WALK_DURATION,
					pose: { rotate: -0.6, translate: { x: 0, y: 0 } },
					ease: 'easeInOut',
				},
			],
		},
	],
};

const GOALKEEPER_CRAB_DURATION = 980;

const GOALKEEPER_CRAB_SEQUENCE: AnimationSequence = {
	name: 'goalkeeperCrab',
	duration: GOALKEEPER_CRAB_DURATION,
	tracks: [
		{
			part: 'leftArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 26, translate: { x: -7, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION * 0.25,
					pose: { rotate: 32, translate: { x: -10, y: -8 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION * 0.5,
					pose: { rotate: 25, translate: { x: -5, y: -5 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION * 0.75,
					pose: { rotate: 30, translate: { x: -9, y: -7 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION,
					pose: { rotate: 26, translate: { x: -7, y: -6 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'rightArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -26, translate: { x: 7, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION * 0.25,
					pose: { rotate: -30, translate: { x: 9, y: -7 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION * 0.5,
					pose: { rotate: -25, translate: { x: 5, y: -5 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION * 0.75,
					pose: { rotate: -32, translate: { x: 10, y: -8 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION,
					pose: { rotate: -26, translate: { x: 7, y: -6 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'leftLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 8, translate: { x: 76, y: 5 }, scale: { x: -1 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION * 0.5,
					pose: { rotate: -8, translate: { x: 86, y: 1 }, scale: { x: -1 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION,
					pose: { rotate: 8, translate: { x: 76, y: 5 }, scale: { x: -1 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'rightLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -8, translate: { x: 6, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION * 0.5,
					pose: { rotate: 8, translate: { x: -5, y: 5 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION,
					pose: { rotate: -8, translate: { x: 6, y: 1 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'body',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -0.8, translate: { x: -1, y: 5 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION * 0.5,
					pose: { rotate: 0.8, translate: { x: 1, y: 2 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION,
					pose: { rotate: -0.8, translate: { x: -1, y: 5 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'head',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -1.5, translate: { x: -1, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION * 0.5,
					pose: { rotate: 1.5, translate: { x: 1, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION,
					pose: { rotate: -1.5, translate: { x: -1, y: 1 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'tail',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -2, translate: { x: -1, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION * 0.5,
					pose: { rotate: 2, translate: { x: 1, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: GOALKEEPER_CRAB_DURATION,
					pose: { rotate: -2, translate: { x: -1, y: 1 } },
					ease: 'easeInOut',
				},
			],
		},
	],
};

const CELEBRATE_DURATION = 900;

const CELEBRATE_SEQUENCE: AnimationSequence = {
	name: 'celebrate',
	duration: CELEBRATE_DURATION,
	tracks: [
		{
			part: 'leftArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 6, translate: { x: 2, y: 2 } },
					ease: 'easeOut',
				},
				{
					at: CELEBRATE_DURATION * 0.25,
					pose: { rotate: -30, translate: { x: -8, y: -10 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION * 0.55,
					pose: { rotate: -16, translate: { x: -4, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION * 0.75,
					pose: { rotate: -32, translate: { x: -10, y: -12 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION,
					pose: { rotate: 6, translate: { x: 2, y: 2 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'rightArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -6, translate: { x: -2, y: 2 } },
					ease: 'easeOut',
				},
				{
					at: CELEBRATE_DURATION * 0.25,
					pose: { rotate: 30, translate: { x: 8, y: -10 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION * 0.55,
					pose: { rotate: 16, translate: { x: 4, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION * 0.75,
					pose: { rotate: 32, translate: { x: 10, y: -12 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION,
					pose: { rotate: -6, translate: { x: -2, y: 2 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'body',
			keyframes: [
				{ at: 0, pose: { translate: { x: 0, y: 0 } }, ease: 'easeOut' },
				{
					at: CELEBRATE_DURATION * 0.2,
					pose: { translate: { x: 0, y: -18 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION * 0.55,
					pose: { translate: { x: 0, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION * 0.8,
					pose: { translate: { x: 0, y: -20 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION,
					pose: { translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'head',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeOut',
				},
				{
					at: CELEBRATE_DURATION * 0.25,
					pose: { rotate: -4, translate: { x: 0, y: -10 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION * 0.5,
					pose: { rotate: 3, translate: { x: 0, y: -3 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION * 0.75,
					pose: { rotate: -5, translate: { x: 0, y: -12 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'leftLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: -2, y: 2 } },
					ease: 'linear',
				},
				{
					at: CELEBRATE_DURATION * 0.25,
					pose: { rotate: 5, translate: { x: -4, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION * 0.5,
					pose: { rotate: -4, translate: { x: 2, y: 3 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION * 0.75,
					pose: { rotate: 6, translate: { x: -4, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION,
					pose: { rotate: 0, translate: { x: -2, y: 2 } },
					ease: 'linear',
				},
			],
		},
		{
			part: 'rightLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 2, y: 2 } },
					ease: 'linear',
				},
				{
					at: CELEBRATE_DURATION * 0.25,
					pose: { rotate: -5, translate: { x: 4, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION * 0.5,
					pose: { rotate: 4, translate: { x: -2, y: 3 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION * 0.75,
					pose: { rotate: -6, translate: { x: 4, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION,
					pose: { rotate: 0, translate: { x: 2, y: 2 } },
					ease: 'linear',
				},
			],
		},
		{
			part: 'tail',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'easeOut',
				},
				{
					at: CELEBRATE_DURATION * 0.5,
					pose: { rotate: 4, translate: { x: 0, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'fin',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'easeOut',
				},
				{
					at: CELEBRATE_DURATION * 0.5,
					pose: { rotate: -2.5, translate: { x: 0, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: CELEBRATE_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'easeIn',
				},
			],
		},
	],
};

const JACKPOT_DURATION = 1300;

const JACKPOT_SEQUENCE: AnimationSequence = {
	name: 'jackpot',
	duration: JACKPOT_DURATION,
	tracks: [
		{
			part: 'leftArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 2, y: 2 } },
					ease: 'easeOut',
				},
				{
					at: JACKPOT_DURATION * 0.35,
					pose: { rotate: -35, translate: { x: -10, y: -12 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION * 0.6,
					pose: { rotate: -18, translate: { x: -6, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION,
					pose: { rotate: 0, translate: { x: 2, y: 2 } },
					ease: 'easeOut',
				},
			],
		},
		{
			part: 'rightArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: -2, y: 2 } },
					ease: 'easeOut',
				},
				{
					at: JACKPOT_DURATION * 0.35,
					pose: { rotate: 35, translate: { x: 10, y: -12 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION * 0.6,
					pose: { rotate: 18, translate: { x: 6, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION,
					pose: { rotate: 0, translate: { x: -2, y: 2 } },
					ease: 'easeOut',
				},
			],
		},
		{
			part: 'body',
			keyframes: [
				{ at: 0, pose: { translate: { x: 0, y: 0 } }, ease: 'easeOut' },
				{
					at: JACKPOT_DURATION * 0.2,
					pose: { translate: { x: 0, y: -22 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION * 0.45,
					pose: { translate: { x: 0, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION * 0.75,
					pose: { translate: { x: 0, y: -14 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION,
					pose: { translate: { x: 0, y: 0 } },
					ease: 'easeOut',
				},
			],
		},
		{
			part: 'head',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeOut',
				},
				{
					at: JACKPOT_DURATION * 0.25,
					pose: { rotate: -6, translate: { x: 0, y: -4 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION * 0.55,
					pose: { rotate: 4, translate: { x: 0, y: -2 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION * 0.75,
					pose: { rotate: -3, translate: { x: 0, y: -3 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeOut',
				},
			],
		},
		{
			part: 'tail',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'easeOut',
				},
				{
					at: JACKPOT_DURATION * 0.35,
					pose: { rotate: 6, translate: { x: 0, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION * 0.7,
					pose: { rotate: -4, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'easeOut',
				},
			],
		},
		{
			part: 'leftLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: -2, y: 2 } },
					ease: 'easeOut',
				},
				{
					at: JACKPOT_DURATION * 0.35,
					pose: { rotate: 7, translate: { x: -4, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION * 0.65,
					pose: { rotate: -3, translate: { x: 2, y: 3 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION,
					pose: { rotate: 0, translate: { x: -2, y: 2 } },
					ease: 'easeOut',
				},
			],
		},
		{
			part: 'rightLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 2, y: 2 } },
					ease: 'easeOut',
				},
				{
					at: JACKPOT_DURATION * 0.35,
					pose: { rotate: -7, translate: { x: 4, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION * 0.65,
					pose: { rotate: 3, translate: { x: -2, y: 3 } },
					ease: 'easeInOut',
				},
				{
					at: JACKPOT_DURATION,
					pose: { rotate: 0, translate: { x: 2, y: 2 } },
					ease: 'easeOut',
				},
			],
		},
	],
};

const SLOT_PULL_DURATION = 900;

const SLOT_PULL_SEQUENCE: AnimationSequence = {
	name: 'slotPull',
	duration: SLOT_PULL_DURATION,
	tracks: [
		{
			part: 'rightArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -6, translate: { x: 0, y: 0 } },
					ease: 'easeOut',
				},
				{
					at: SLOT_PULL_DURATION * 0.3,
					pose: { rotate: 45, translate: { x: -10, y: 30 } },
					ease: 'easeInOut',
				},
				{
					at: SLOT_PULL_DURATION * 0.6,
					pose: { rotate: -22, translate: { x: -4, y: 46 } },
					ease: 'easeInOut',
				},
				{
					at: SLOT_PULL_DURATION,
					pose: { rotate: -6, translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'body',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeOut',
				},
				{
					at: SLOT_PULL_DURATION * 0.3,
					pose: { rotate: 8, translate: { x: -8, y: 10 } },
					ease: 'easeInOut',
				},
				{
					at: SLOT_PULL_DURATION * 0.55,
					pose: { rotate: -4, translate: { x: -2, y: -3 } },
					ease: 'easeInOut',
				},
				{
					at: SLOT_PULL_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'head',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeOut',
				},
				{
					at: SLOT_PULL_DURATION * 0.3,
					pose: { rotate: 3, translate: { x: -4, y: 6 } },
					ease: 'easeInOut',
				},
				{
					at: SLOT_PULL_DURATION * 0.6,
					pose: { rotate: -2, translate: { x: -1, y: 3 } },
					ease: 'easeInOut',
				},
				{
					at: SLOT_PULL_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'leftArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 3, translate: { x: 2, y: 0 } },
					ease: 'easeOut',
				},
				{
					at: SLOT_PULL_DURATION * 0.35,
					pose: { rotate: -3, translate: { x: -2, y: 2 } },
					ease: 'easeInOut',
				},
				{
					at: SLOT_PULL_DURATION * 0.7,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: SLOT_PULL_DURATION,
					pose: { rotate: 3, translate: { x: 2, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'tail',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'easeOut',
				},
				{
					at: SLOT_PULL_DURATION * 0.4,
					pose: { rotate: -3, translate: { x: 0, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: SLOT_PULL_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'easeIn',
				},
			],
		},
	],
};

const SUSPENSE_DURATION = 1100;

const SUSPENSE_SEQUENCE: AnimationSequence = {
	name: 'suspense',
	duration: SUSPENSE_DURATION,
	tracks: [
		{
			part: 'body',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'linear',
				},
				{
					at: SUSPENSE_DURATION * 0.2,
					pose: { rotate: -2, translate: { x: -4, y: -2 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION * 0.4,
					pose: { rotate: 2, translate: { x: 4, y: -2 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION * 0.6,
					pose: { rotate: -1.5, translate: { x: -3, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION * 0.8,
					pose: { rotate: 1.5, translate: { x: 3, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'head',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'linear',
				},
				{
					at: SUSPENSE_DURATION * 0.25,
					pose: { rotate: -3, translate: { x: -4, y: -3 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION * 0.5,
					pose: { rotate: 3, translate: { x: 4, y: -3 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION * 0.75,
					pose: { rotate: -2, translate: { x: -3, y: -2 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'leftArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: -2, y: 1 } },
					ease: 'linear',
				},
				{
					at: SUSPENSE_DURATION * 0.3,
					pose: { rotate: -6, translate: { x: -5, y: 2 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION * 0.6,
					pose: { rotate: 3, translate: { x: -1, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION,
					pose: { rotate: 0, translate: { x: -2, y: 1 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'rightArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 2, y: 1 } },
					ease: 'linear',
				},
				{
					at: SUSPENSE_DURATION * 0.3,
					pose: { rotate: 6, translate: { x: 5, y: 2 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION * 0.6,
					pose: { rotate: -3, translate: { x: 1, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION,
					pose: { rotate: 0, translate: { x: 2, y: 1 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'tail',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'linear',
				},
				{
					at: SUSPENSE_DURATION * 0.3,
					pose: { rotate: 2.5, translate: { x: 0, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION * 0.6,
					pose: { rotate: -2.5, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: SUSPENSE_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'easeIn',
				},
			],
		},
	],
};

const JUMP_DURATION = 900;

const JUMP_SEQUENCE: AnimationSequence = {
	name: 'jump',
	shadow: 'airborne',
	duration: JUMP_DURATION,
	tracks: [
		{
			part: 'body',
			keyframes: [
				{ at: 0, pose: { translate: { x: 0, y: 0 } }, ease: 'easeOut' },
				{
					at: JUMP_DURATION * 0.35,
					pose: { translate: { x: 0, y: -26 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION * 0.55,
					pose: { translate: { x: 0, y: -4 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION,
					pose: { translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'head',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeOut',
				},
				{
					at: JUMP_DURATION * 0.35,
					pose: { rotate: -6, translate: { x: 0, y: -8 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION * 0.6,
					pose: { rotate: 3, translate: { x: 0, y: -4 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'leftArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -5, translate: { x: -2, y: 0 } },
					ease: 'easeOut',
				},
				{
					at: JUMP_DURATION * 0.3,
					pose: { rotate: -32, translate: { x: -10, y: -12 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION * 0.6,
					pose: { rotate: -12, translate: { x: -6, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION,
					pose: { rotate: -5, translate: { x: -2, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'rightArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 5, translate: { x: 2, y: 0 } },
					ease: 'easeOut',
				},
				{
					at: JUMP_DURATION * 0.3,
					pose: { rotate: 32, translate: { x: 10, y: -12 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION * 0.6,
					pose: { rotate: 12, translate: { x: 6, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION,
					pose: { rotate: 5, translate: { x: 2, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'leftLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: -2, y: 2 } },
					ease: 'easeOut',
				},
				{
					at: JUMP_DURATION * 0.3,
					pose: { rotate: 12, translate: { x: 6, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION * 0.65,
					pose: { rotate: -4, translate: { x: -4, y: 2 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION,
					pose: { rotate: 0, translate: { x: -2, y: 2 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'rightLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 2, y: 2 } },
					ease: 'easeOut',
				},
				{
					at: JUMP_DURATION * 0.3,
					pose: { rotate: -12, translate: { x: -6, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION * 0.65,
					pose: { rotate: 4, translate: { x: 4, y: 2 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION,
					pose: { rotate: 0, translate: { x: 2, y: 2 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'tail',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'easeOut',
				},
				{
					at: JUMP_DURATION * 0.4,
					pose: { rotate: 8, translate: { x: 0, y: -4 } },
					ease: 'easeInOut',
				},
				{
					at: JUMP_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 1 } },
					ease: 'easeIn',
				},
			],
		},
	],
};

const SIT_DURATION = 1100;

const SIT_SEQUENCE: AnimationSequence = {
	name: 'sit',
	duration: SIT_DURATION,
	tracks: [
		{
			part: 'body',
			keyframes: [
				{ at: 0, pose: { translate: { x: 0, y: 0 } }, ease: 'easeOut' },
				{
					at: SIT_DURATION * 0.6,
					pose: { translate: { x: 0, y: 32 } },
					ease: 'easeInOut',
				},
				{
					at: SIT_DURATION,
					pose: { translate: { x: 0, y: 34 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'head',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeOut',
				},
				{
					at: SIT_DURATION * 0.5,
					pose: { rotate: 6, translate: { x: 0, y: 6 } },
					ease: 'easeInOut',
				},
				{
					at: SIT_DURATION,
					pose: { rotate: 4, translate: { x: 0, y: 8 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'leftLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: -2, y: 2 } },
					ease: 'easeOut',
				},
				{
					at: SIT_DURATION * 0.3,
					pose: { rotate: -8, translate: { x: 4, y: 4 } },
					ease: 'easeInOut',
				},
				{
					at: SIT_DURATION * 0.55,
					pose: { rotate: -28, translate: { x: 6, y: 8 } },
					ease: 'easeInOut',
				},
				{
					at: SIT_DURATION,
					pose: { rotate: -30, translate: { x: 6, y: 8 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'rightLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 2, y: 2 } },
					ease: 'easeOut',
				},
				{
					at: SIT_DURATION * 0.4,
					pose: { rotate: -8, translate: { x: -4, y: 4 } },
					ease: 'easeInOut',
				},
				{
					at: SIT_DURATION * 0.7,
					pose: { rotate: -28, translate: { x: -6, y: 8 } },
					ease: 'easeInOut',
				},
				{
					at: SIT_DURATION,
					pose: { rotate: -30, translate: { x: -6, y: 8 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'leftArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 2, y: 2 } },
					ease: 'easeOut',
				},
				{
					at: SIT_DURATION * 0.6,
					pose: { rotate: 10, translate: { x: -4, y: 6 } },
					ease: 'easeInOut',
				},
				{
					at: SIT_DURATION,
					pose: { rotate: 12, translate: { x: -4, y: 8 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'rightArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: -2, y: 2 } },
					ease: 'easeOut',
				},
				{
					at: SIT_DURATION * 0.6,
					pose: { rotate: 10, translate: { x: 4, y: 6 } },
					ease: 'easeInOut',
				},
				{
					at: SIT_DURATION,
					pose: { rotate: 12, translate: { x: 4, y: 8 } },
					ease: 'easeIn',
				},
			],
		},
	],
};

const STAND_DURATION = 1000;

const STAND_SEQUENCE: AnimationSequence = {
	name: 'standUp',
	duration: STAND_DURATION,
	tracks: [
		{
			part: 'body',
			keyframes: [
				{ at: 0, pose: { translate: { x: 0, y: 34 } }, ease: 'easeOut' },
				{
					at: STAND_DURATION * 0.5,
					pose: { translate: { x: 0, y: 14 } },
					ease: 'easeInOut',
				},
				{
					at: STAND_DURATION,
					pose: { translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'head',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 4, translate: { x: 0, y: 8 } },
					ease: 'easeOut',
				},
				{
					at: STAND_DURATION * 0.6,
					pose: { rotate: -3, translate: { x: 0, y: 4 } },
					ease: 'easeInOut',
				},
				{
					at: STAND_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'leftLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -30, translate: { x: 6, y: 8 } },
					ease: 'easeOut',
				},
				{
					at: STAND_DURATION * 0.45,
					pose: { rotate: -12, translate: { x: 4, y: 4 } },
					ease: 'easeInOut',
				},
				{
					at: STAND_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'rightLeg',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -30, translate: { x: -6, y: 8 } },
					ease: 'easeOut',
				},
				{
					at: STAND_DURATION * 0.55,
					pose: { rotate: -12, translate: { x: -4, y: 4 } },
					ease: 'easeInOut',
				},
				{
					at: STAND_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'leftArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 12, translate: { x: -4, y: 6 } },
					ease: 'easeOut',
				},
				{
					at: STAND_DURATION * 0.5,
					pose: { rotate: 4, translate: { x: -2, y: 3 } },
					ease: 'easeInOut',
				},
				{
					at: STAND_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
		{
			part: 'rightArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 12, translate: { x: 4, y: 6 } },
					ease: 'easeOut',
				},
				{
					at: STAND_DURATION * 0.5,
					pose: { rotate: 4, translate: { x: 2, y: 3 } },
					ease: 'easeInOut',
				},
				{
					at: STAND_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeIn',
				},
			],
		},
	],
};

const IDLE_DURATION = 1000;

const IDLE_SEQUENCE: AnimationSequence = {
	name: 'idle',
	duration: IDLE_DURATION,
	tracks: [
		{
			part: 'body',
			keyframes: [
				{ at: 0, pose: { translate: { x: 0, y: 0 } }, ease: 'easeInOut' },
				{
					at: IDLE_DURATION * 0.5,
					pose: { translate: { x: 0, y: -6 } },
					ease: 'easeInOut',
				},
				{
					at: IDLE_DURATION,
					pose: { translate: { x: 0, y: 0 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'head',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -0.4, translate: { x: 0, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: IDLE_DURATION * 0.5,
					pose: { rotate: 0.6, translate: { x: 0, y: -2 } },
					ease: 'easeInOut',
				},
				{
					at: IDLE_DURATION,
					pose: { rotate: -0.4, translate: { x: 0, y: 0 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'tail',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 1.5, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: IDLE_DURATION * 0.5,
					pose: { rotate: -1.5, translate: { x: 0, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: IDLE_DURATION,
					pose: { rotate: 1.5, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'leftArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -2, translate: { x: -1, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: IDLE_DURATION * 0.5,
					pose: { rotate: 2, translate: { x: 1, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: IDLE_DURATION,
					pose: { rotate: -2, translate: { x: -1, y: 1 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'rightArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 2, translate: { x: 1, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: IDLE_DURATION * 0.5,
					pose: { rotate: -2, translate: { x: -1, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: IDLE_DURATION,
					pose: { rotate: 2, translate: { x: 1, y: 1 } },
					ease: 'easeInOut',
				},
			],
		},
	],
};

const TALK_MICROPHONE_DURATION = 1280;

export const TALK_MICROPHONE_PRESET = 'talkMicrophone';

const TALK_MICROPHONE_SEQUENCE: AnimationSequence = {
	name: TALK_MICROPHONE_PRESET,
	duration: TALK_MICROPHONE_DURATION,
	tracks: [
		{
			part: 'leftArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -50, translate: { x: -4, y: 26 } },
					ease: 'easeInOut',
				},
				{
					at: 220,
					pose: { rotate: -56, translate: { x: -2, y: 20 } },
					ease: 'easeInOut',
				},
				{
					at: 560,
					pose: { rotate: -52, translate: { x: -3, y: 23 } },
					ease: 'easeInOut',
				},
				{
					at: 920,
					pose: { rotate: -46, translate: { x: -5, y: 30 } },
					ease: 'easeInOut',
				},
				{
					at: TALK_MICROPHONE_DURATION,
					pose: { rotate: -50, translate: { x: -4, y: 26 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'rightArm',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 1, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: TALK_MICROPHONE_DURATION * 0.5,
					pose: { rotate: -3, translate: { x: -1, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: TALK_MICROPHONE_DURATION,
					pose: { rotate: 1, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'body',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: 560,
					pose: { rotate: -1.2, translate: { x: 0, y: -5 } },
					ease: 'easeInOut',
				},
				{
					at: 920,
					pose: { rotate: 0.8, translate: { x: 0, y: -2 } },
					ease: 'easeInOut',
				},
				{
					at: TALK_MICROPHONE_DURATION,
					pose: { rotate: 0, translate: { x: 0, y: 0 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'head',
			keyframes: [
				{
					at: 0,
					pose: { rotate: -0.5, translate: { x: 0, y: 0 } },
					ease: 'easeInOut',
				},
				{
					at: 360,
					pose: { rotate: 2.5, translate: { x: 1, y: -2 } },
					ease: 'easeInOut',
				},
				{
					at: 760,
					pose: { rotate: -2, translate: { x: -1, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: TALK_MICROPHONE_DURATION,
					pose: { rotate: -0.5, translate: { x: 0, y: 0 } },
					ease: 'easeInOut',
				},
			],
		},
		{
			part: 'tail',
			keyframes: [
				{
					at: 0,
					pose: { rotate: 1, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
				{
					at: TALK_MICROPHONE_DURATION * 0.5,
					pose: { rotate: -2, translate: { x: 0, y: -1 } },
					ease: 'easeInOut',
				},
				{
					at: TALK_MICROPHONE_DURATION,
					pose: { rotate: 1, translate: { x: 0, y: 1 } },
					ease: 'easeInOut',
				},
			],
		},
	],
};

function combineSequences(name: string, items: Array<SequenceWithHold>): AnimationSequence {
	const trackMap = new Map<AnimationPart, Array<AnimationKeyframe>>();
	let offset = 0;

	for (const { sequence, hold = 0 } of items) {
		const startOffset = offset;
		const endOffset = startOffset + sequence.duration;

		for (const track of sequence.tracks) {
			const existing = trackMap.get(track.part) ?? [];
			for (const keyframe of track.keyframes) {
				existing.push({ ...keyframe, at: keyframe.at + startOffset });
			}
			trackMap.set(track.part, existing);
		}

		if (hold > 0) {
			for (const track of sequence.tracks) {
				const existing = trackMap.get(track.part);
				const lastKeyframe = track.keyframes.at(-1);
				if (!existing || !lastKeyframe) {
					continue;
				}

				existing.push({
					...lastKeyframe,
					at: endOffset + hold,
				});
			}
		}

		offset = endOffset + hold;
	}

	const combinedTracks = Array.from(trackMap.entries()).map(([part, keyframes]) => ({
		part,
		keyframes,
	}));

	return {
		name,
		duration: offset,
		tracks: combinedTracks,
	};
}

const SHOWCASE_SEQUENCE: AnimationSequence = {
	shadow: 'airborne',
	...combineSequences('walkJumpSit', [
		{ sequence: WALK_SEQUENCE },
		{ sequence: JUMP_SEQUENCE, hold: 120 },
		{ sequence: SIT_SEQUENCE, hold: 200 },
		{ sequence: STAND_SEQUENCE },
		{ sequence: IDLE_SEQUENCE, hold: 0 },
	]),
};

export const CORE_PRESET_SEQUENCES = {
	walk: WALK_SEQUENCE,
	goalkeeperCrab: GOALKEEPER_CRAB_SEQUENCE,
	celebrate: CELEBRATE_SEQUENCE,
	jackpot: JACKPOT_SEQUENCE,
	slotPull: SLOT_PULL_SEQUENCE,
	suspense: SUSPENSE_SEQUENCE,
	jump: JUMP_SEQUENCE,
	sit: SIT_SEQUENCE,
	stand: STAND_SEQUENCE,
	idle: IDLE_SEQUENCE,
	[TALK_MICROPHONE_PRESET]: TALK_MICROPHONE_SEQUENCE,
	walkJumpSit: SHOWCASE_SEQUENCE,
} satisfies AnimationPresetCatalogue;

export function getCorePresetSequence(name: string): AnimationSequence | undefined {
	const presets: AnimationPresetCatalogue = CORE_PRESET_SEQUENCES;
	return presets[name];
}
