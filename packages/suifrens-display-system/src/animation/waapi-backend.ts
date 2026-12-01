// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { airborneShadowStyle } from '../helpers/animation/airborne-shadow.js';
import { composePartTransform } from '../helpers/animation/compose-part-transform.js';
import { normalizePlayback } from '../helpers/animation/normalize-playback.js';
import { getPartDefinition } from '../helpers/animation/parts.js';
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
import { matrixToAnimationTransform, parseMatrix } from '../utils/matrix.js';
import type { AnimationStore } from './animation-store.js';

type BackendPreference = 'auto' | 'waapi' | 'fallback';

type WaapiTarget = AnimationTarget & {
	element: SVGGraphicsElement;
};

type WaapiStartResult =
	| {
			handled: true;
			cleanup: () => void;
			pause: () => void;
			play: () => void;
	  }
	| {
			handled: false;
	  };

const KEYFRAME_SAMPLES_PER_SECOND = 30;
const SAMPLE_INTERVAL_MS = 1000 / KEYFRAME_SAMPLES_PER_SECOND;

declare global {
	var __SUIFREN_ANIMATION_BACKEND__: BackendPreference | undefined;
}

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

function matchesTrack(
	target: AnimationTarget,
	parts: ReadonlySet<AnimationPart>,
): target is WaapiTarget {
	let part: AnimationPart | undefined = target.part;
	while (part && !parts.has(part)) {
		part = getPartDefinition(part).parent;
	}
	return part != null && target.element != null;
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
			offsets.add(Math.min(Math.max(frame.at, 0), duration));
		}
	}
	return Array.from(offsets).toSorted((a, b) => a - b);
}

function buildTargetKeyframes(
	{ part, baseTransform, pivotOverride }: WaapiTarget,
	sequence: AnimationSequence,
	offsets: Array<number>,
): Array<Keyframe> {
	const duration = Math.max(sequence.duration, 1);
	return offsets.map((time) => ({
		offset: time / duration,
		transform: matrixToAnimationTransform(
			parseMatrix(
				composePartTransform(
					part,
					baseTransform,
					interpolateSequencePoses(sequence, time),
					pivotOverride,
				),
			)!,
		),
		easing: 'linear',
	}));
}

const SEQUENCE_KEYFRAME_CACHE = new WeakMap<AnimationSequence, Map<string, Array<Keyframe>>>();

function getTargetKeyframes(
	target: WaapiTarget,
	sequence: AnimationSequence,
	offsets: Array<number>,
): Array<Keyframe> {
	let cache = SEQUENCE_KEYFRAME_CACHE.get(sequence);
	if (!cache) {
		cache = new Map();
		SEQUENCE_KEYFRAME_CACHE.set(sequence, cache);
	}
	const { part, baseTransform, pivotOverride: pivot } = target;
	const key = `${part}|${baseTransform ?? ''}|${pivot?.x ?? ''}|${pivot?.y ?? ''}`;
	const cached = cache.get(key);
	if (cached) {
		return cached;
	}
	const keyframes = buildTargetKeyframes(target, sequence, offsets);
	cache.set(key, keyframes);
	return keyframes;
}

function setBaseTransform({ element, baseTransform }: WaapiTarget): void {
	if (baseTransform != null && baseTransform !== '') {
		element.setAttribute('transform', baseTransform);
	} else {
		element.removeAttribute('transform');
	}
}

export function startWaapiAnimation(
	store: AnimationStore,
	config: AnimationConfig | null,
	root: SVGGElement | null,
): WaapiStartResult {
	const preference = resolveBackendPreference();
	if (preference === 'fallback') {
		return { handled: false };
	}

	if (!config) {
		store.clear();
		return {
			handled: true,
			cleanup: () => {},
			pause: () => {},
			play: () => {},
		};
	}

	if (!('sequence' in config)) {
		return { handled: false };
	}

	if (!root || !supportsSvgWaapi()) {
		return preference === 'waapi'
			? {
					handled: true,
					cleanup: () => {},
					pause: () => {},
					play: () => {},
				}
			: { handled: false };
	}

	const playState = config.playState ?? 'running';
	const sequence = config.sequence;
	const parts = new Set(sequence.tracks.map(({ part }) => part));
	const targets = store.getAnimationTargets().filter((target) => matchesTrack(target, parts));

	if (playState === 'idle' || playState === 'stopped') {
		store.clear();
		for (const target of targets) {
			setBaseTransform(target);
		}
		return {
			handled: true,
			cleanup: () => {},
			pause: () => {},
			play: () => {},
		};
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
	const duration = sequence.duration / speed;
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
	if (config.startAt === 'end') {
		clock.currentTime = duration;
	}
	if (paused) {
		clock.pause();
	}

	const animations = new Map<SVGGraphicsElement, Animation>();
	function attach(element: SVGGraphicsElement, frames: Array<Keyframe>): void {
		const animation = element.animate(frames, timing);
		animations.set(element, animation);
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

	function addTarget(target: WaapiTarget): void {
		setBaseTransform(target);
		attach(target.element, getTargetKeyframes(target, sequence, offsets));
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
			if (!paused || playState !== 'running') {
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
