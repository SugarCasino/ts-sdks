// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { airborneShadowStyle } from '../helpers/animation/airborne-shadow.js';
import {
	composePartTransform,
	setTransformAttribute,
} from '../helpers/animation/compose-part-transform.js';
import { normalizePlayback } from '../helpers/animation/normalize-playback.js';
import { partAncestors } from '../helpers/animation/parts.js';
import {
	interpolatePose,
	interpolateSequencePoses,
} from '../helpers/animation/pose-interpolation.js';
import type {
	AnimationConfig,
	AnimationPart,
	AnimationSequence,
	AnimationTarget,
} from '../types/animation.type.js';
import { clamp } from '../utils/clamp.js';
import { matrixToAnimationTransform, parseMatrix } from '../utils/matrix.js';
import type { AnimationStore } from './animation-store.js';

type BackendPreference = 'auto' | 'waapi' | 'fallback';

export type WaapiStartResult =
	| {
			handled: true;
			cleanup: () => void;
			elapsed?: () => number;
			update?: (config: AnimationConfig | null) => boolean;
			pause: () => void;
			play: () => void;
	  }
	| {
			handled: false;
	  };

type WaapiStart = {
	store: AnimationStore;
	config: AnimationConfig | null;
	root: SVGGElement | null;
	elapsed: number;
};

declare global {
	var __SUIFREN_ANIMATION_BACKEND__: BackendPreference | undefined;
}

const KEYFRAME_SAMPLES_PER_SECOND = 30;
const SAMPLE_INTERVAL_MS = 1000 / KEYFRAME_SAMPLES_PER_SECOND;

const INACTIVE_WAAPI = {
	handled: true,
	cleanup: () => {},
	pause: () => {},
	play: () => {},
} satisfies WaapiStartResult;

const SEQUENCE_KEYFRAME_CACHE = new WeakMap<AnimationSequence, Map<string, Array<Keyframe>>>();

function resolveBackendPreference(): BackendPreference {
	return globalThis.__SUIFREN_ANIMATION_BACKEND__ ?? 'auto';
}

function supportsSvgWaapi(): boolean {
	return (
		typeof SVGElement !== 'undefined' &&
		typeof Element !== 'undefined' &&
		typeof Element.prototype.animate === 'function'
	);
}

function matchesTrack(target: AnimationTarget, parts: ReadonlySet<AnimationPart>): boolean {
	return [target.part, ...partAncestors(target.part)].some((part) => parts.has(part));
}

function playbackDirection(
	direction: AnimationConfig['direction'],
	alternate: boolean,
): PlaybackDirection {
	if (direction === 'reverse') {
		return alternate ? 'alternate-reverse' : 'reverse';
	}
	return alternate ? 'alternate' : 'normal';
}

function buildOffsets({ duration, tracks }: AnimationSequence): Array<number> {
	const offsets = new Set<number>([0, duration]);
	for (let time = SAMPLE_INTERVAL_MS; time < duration; time += SAMPLE_INTERVAL_MS) {
		offsets.add(Math.min(duration, time));
	}
	for (const track of tracks) {
		for (const frame of track.keyframes) {
			offsets.add(clamp({ value: frame.at, min: 0, max: duration }));
		}
	}
	return Array.from(offsets).toSorted((a, b) => a - b);
}

type TargetKeyframes = {
	target: AnimationTarget;
	sequence: AnimationSequence;
	offsets: Array<number>;
};

function buildTargetKeyframes({ target, sequence, offsets }: TargetKeyframes): Array<Keyframe> {
	const { part, baseTransform, isHandheld } = target;
	const duration = Math.max(sequence.duration, 1);
	const frames: Array<Keyframe> = [];
	let previousArmRoll: boolean | undefined;
	for (const time of offsets) {
		const poses = interpolateSequencePoses({ sequence, time });
		const offset = time / duration;
		const addFrame = () => {
			const transform = parseMatrix(
				composePartTransform({ part, baseTransform, poses, isHandheld }),
			)!;
			frames.push({ offset, transform: matrixToAnimationTransform(transform), easing: 'linear' });
		};
		if (!isHandheld && (part === 'leftArm' || part === 'rightArm')) {
			const pose = poses.get(part);
			const armRoll = pose?.armRoll === true;
			if (previousArmRoll != null && previousArmRoll !== armRoll) {
				// Both orientations share the same joint position. Duplicate the offset
				// so CSS never interpolates between opposing scale signs.
				poses.set(part, { ...pose, armRoll: previousArmRoll });
				addFrame();
				if (pose) {
					poses.set(part, pose);
				} else {
					poses.delete(part);
				}
			}
			previousArmRoll = armRoll;
		}
		addFrame();
	}
	return frames;
}

function getTargetKeyframes({ target, sequence, offsets }: TargetKeyframes): Array<Keyframe> {
	let cache = SEQUENCE_KEYFRAME_CACHE.get(sequence);
	if (!cache) {
		cache = new Map();
		SEQUENCE_KEYFRAME_CACHE.set(sequence, cache);
	}
	const { part, baseTransform, isHandheld } = target;
	const key = `${part}|${baseTransform ?? ''}|${isHandheld}`;
	const cached = cache.get(key);
	if (cached) {
		return cached;
	}
	const keyframes = buildTargetKeyframes({ target, sequence, offsets });
	cache.set(key, keyframes);
	return keyframes;
}

function setBaseTransform({ element, baseTransform }: AnimationTarget): void {
	// An empty base transform removes the attribute.
	setTransformAttribute(element, baseTransform === '' ? undefined : baseTransform);
}

export function startWaapiAnimation({
	store,
	config,
	root,
	elapsed,
}: WaapiStart): WaapiStartResult {
	const preference = resolveBackendPreference();
	if (preference === 'fallback') {
		return { handled: false };
	}

	if (!config) {
		store.clear();
		return INACTIVE_WAAPI;
	}

	if (!('sequence' in config)) {
		return { handled: false };
	}

	if (!root || !supportsSvgWaapi()) {
		return preference === 'waapi' ? INACTIVE_WAAPI : { handled: false };
	}

	let playState = config.playState ?? 'running';
	const sequence = config.sequence;
	const parts = new Set(sequence.tracks.map(({ part }) => part));
	const targets = store.getAnimationTargets().filter((target) => matchesTrack(target, parts));

	if (playState === 'idle' || playState === 'stopped') {
		store.clear();
		for (const target of targets) {
			setBaseTransform(target);
		}
		return INACTIVE_WAAPI;
	}

	if (targets.length === 0) {
		return { handled: false };
	}

	if (sequence.duration <= 0) {
		return { handled: false };
	}

	store.clear();

	const offsets = buildOffsets(sequence);
	const { speed, iterations, alternate } = normalizePlayback(config.playback);
	const duration = sequence.duration;
	const direction = playbackDirection(config.direction, alternate);
	const timing = {
		duration,
		iterations,
		direction,
		easing: 'linear',
		fill: config.holdOnComplete === true ? 'forwards' : 'none',
	} satisfies KeyframeAnimationOptions;
	// Keep time on the provider even when the last animated accessory is removed.
	const clock = root.animate([], timing);
	let paused = playState === 'paused';
	let rate = speed;
	clock.playbackRate = rate;
	if (elapsed > 0) {
		clock.currentTime = elapsed;
	}
	if (paused) {
		clock.pause();
	}

	const animations = new Map<SVGGraphicsElement, Animation>();
	function attach(element: SVGGraphicsElement, frames: Array<Keyframe>): void {
		const animation = element.animate(frames, timing);
		animations.set(element, animation);
		animation.playbackRate = rate;
		if (!paused && clock.startTime != null) {
			animation.startTime = clock.startTime;
		} else {
			animation.currentTime = clock.currentTime;
			if (paused) {
				animation.pause();
			}
		}

		if (timing.fill === 'none') {
			animation.finished
				.then(() => {
					animation.cancel();
				})
				.catch(() => {});
		}
	}

	function addTarget(target: AnimationTarget): void {
		setBaseTransform(target);
		attach(target.element, getTargetKeyframes({ target, sequence, offsets }));
	}

	for (const target of targets) {
		addTarget(target);
	}
	const shadows = store.getAirborneShadows();
	const bodyTrack = sequence.tracks.findLast((track) => track.part === 'body');
	if (shadows.size > 0 && bodyTrack) {
		const frames = offsets.map((time) => ({
			offset: time / sequence.duration,
			...airborneShadowStyle(interpolatePose(bodyTrack, time)),
		}));
		for (const element of shadows) {
			attach(element, frames);
		}
	}

	const unsubscribe = store.subscribeTargets((target, change) => {
		if (!matchesTrack(target, parts)) {
			return;
		}
		if (change === 'add') {
			addTarget(target);
		} else {
			animations.get(target.element)?.cancel();
			animations.delete(target.element);
		}
	});
	return {
		handled: true,
		elapsed: () => Number(clock.currentTime ?? 0),
		update: (next) => {
			if (
				!next ||
				next.sequence !== sequence ||
				next.playState === 'stopped' ||
				next.playState === 'idle' ||
				next.direction !== config.direction ||
				next.startAt !== config.startAt ||
				next.trigger !== config.trigger ||
				next.holdOnComplete !== config.holdOnComplete
			) {
				return false;
			}
			const playback = normalizePlayback(next.playback);
			if (playback.iterations !== iterations || playback.alternate !== alternate) {
				return false;
			}
			playState = next.playState ?? 'running';
			if (rate !== playback.speed) {
				rate = playback.speed;
				clock.playbackRate = rate;
				for (const animation of animations.values()) {
					animation.playbackRate = rate;
				}
			}
			return true;
		},
		pause: () => {
			if (paused || clock.playState === 'finished') {
				return;
			}
			paused = true;
			clock.pause();
			for (const animation of animations.values()) {
				animation.pause();
			}
		},
		play: () => {
			if (playState !== 'running' || !paused || clock.playState === 'finished') {
				return;
			}
			paused = false;
			clock.play();
			for (const animation of animations.values()) {
				animation.play();
			}
		},
		cleanup: () => {
			unsubscribe();
			clock.cancel();
			for (const animation of animations.values()) {
				animation.cancel();
			}
			animations.clear();
		},
	};
}
