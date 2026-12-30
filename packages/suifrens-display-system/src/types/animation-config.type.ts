// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { AnimationPresetName } from '../animation/presets/index.js';
import type {
	AnimationDirection,
	AnimationSequence,
	PlaybackOptions,
	PlayState,
	SequenceBoundary,
} from './animation.type.js';

type AnimationBaseConfig = {
	playback?: PlaybackOptions;
	playState?: PlayState;
	direction?: AnimationDirection;
	/** Changing the trigger value restarts the animation timeline. */
	trigger?: string | number;
	/** Defines the resting start position when resetting or restarting. */
	startAt?: SequenceBoundary;
	/** Keeps the final pose instead of clearing once iterations end. */
	holdOnComplete?: boolean;
	/** Time in ms to blend from the previous pose into this animation. Use 0 to disable blending. */
	transitionMs?: number;
};

export type AnimationConfig =
	| (AnimationBaseConfig & {
			sequence: AnimationSequence;
			preset?: never;
	  })
	| (AnimationBaseConfig & {
			preset: AnimationPresetName;
			sequence?: never;
	  });
