// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { AnimationPresetName } from '../animation/presets/index.js';

export type AnimationRegistration = {
	element: SVGGraphicsElement;
	baseTransform: string | undefined;
	/** Held objects follow the arm but never turn over with the palm. */
	heldObject: boolean;
	lastTransform?: string;
};

export type NormalizedPlayback = {
	iterations: number;
	alternate: boolean;
	speed: number;
};

export type EasingFunction = (t: number) => number;

export type Matrix = [number, number, number, number, number, number];

export type ArmPart = 'leftArm' | 'rightArm';
export type LegPart = 'leftLeg' | 'rightLeg';
export type AnimationPart = 'body' | 'head' | ArmPart | LegPart | 'tail' | 'fin';

export type PartPose = {
	rotate?: number;
	translate?: { x: number; y: number };
	scale?: { x?: number; y?: number };
	/** Turns an arm over along its shoulder-to-grip axis at the authored keyframe. */
	armRoll?: boolean;
};

export type EasingName = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';

export type AnimationKeyframe = {
	at: number;
	pose: PartPose;
	ease?: EasingName;
};

export type AnimationTrack = {
	part: AnimationPart;
	keyframes: Array<AnimationKeyframe>;
};

export type AnimationShadow = 'static' | 'projected' | 'airborne';

export type AnimationSequence = {
	name?: string;
	/** Ground shadow behavior when the image enables its shadow. Defaults to 'static'. */
	shadow?: AnimationShadow;
	duration: number;
	tracks: Array<AnimationTrack>;
};

export type AnimationPresetCatalogue = Record<string, AnimationSequence>;

export type PlaybackOptions = {
	/** Number of directional passes to execute. Defaults to 1. Use "infinite" to repeat forever. */
	iterations?: number | 'infinite';
	/** Mirrors the sequence on every other iteration (forward then backward). */
	alternate?: boolean;
	/** Speed multiplier, where 1 is the authored speed. */
	speed?: number;
};

export type AnimationDirection = 'forward' | 'reverse';

/** Forward (1) or backward (-1) through a sequence. */
export type PlaybackSign = 1 | -1;

export type SequenceBoundary = 'start' | 'end';

export type PlayState = 'idle' | 'running' | 'paused' | 'stopped';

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

export type AnimationTarget = Pick<
	AnimationRegistration,
	'element' | 'baseTransform' | 'heldObject'
> & {
	part: AnimationPart;
};
