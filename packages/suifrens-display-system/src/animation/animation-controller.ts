// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizePlayback } from '../helpers/animation/normalize-playback.js';
import { interpolatePartPose } from '../helpers/animation/pose-interpolation.js';
import type { AnimationConfig } from '../types/animation-config.type.js';
import type {
	AnimationPart,
	AnimationSequence,
	PartPose,
	PlaybackOptions,
	PlaybackSign,
	PlayState,
	SequenceBoundary,
} from '../types/animation.type.js';
import { clamp } from '../utils/clamp.js';
import { smoothstep } from '../utils/easing.js';
import type { AnimationStore } from './animation-store.js';
import { SequencePlayer } from './sequence-player.js';

const DEFAULT_TRANSITION_MS = 140;

function playbackSignature(playback?: PlaybackOptions): string {
	const { iterations, alternate, speed } = normalizePlayback(playback);
	return `${iterations}|${alternate ? 1 : 0}|${speed}`;
}

export class AnimationController {
	private readonly store: AnimationStore;
	private readonly player = new SequencePlayer();
	private sequence: AnimationSequence | null = null;
	private playbackSignature: string | null = null;
	private currentDirection: PlaybackSign = 1;
	private currentPlayState: PlayState = 'idle';
	private lastStartAt: SequenceBoundary = 'start';
	private lastTrigger: string | number | undefined;
	private holdOnComplete = false;
	private transitionFrom: Map<AnimationPart, PartPose> | null = null;
	private transitionElapsed = 0;
	private transitionDurationMs = DEFAULT_TRANSITION_MS;
	private lastPoses = new Map<AnimationPart, PartPose>();
	private completionSettled = true;

	constructor(store: AnimationStore) {
		this.store = store;
	}

	applyConfig(config: AnimationConfig | null, allowTransition = true): void {
		if (!config?.sequence || config.playState === 'idle') {
			this.stop();
			return;
		}

		const { sequence } = config;
		const direction: PlaybackSign = config.direction === 'reverse' ? -1 : 1;
		const startAt = config.startAt ?? (direction === -1 ? 'end' : 'start');
		const incomingSignature = playbackSignature(config.playback);
		const sequenceChanged = this.sequence !== sequence;
		const playbackChanged = this.playbackSignature !== incomingSignature;
		const triggerChanged = config.trigger !== this.lastTrigger;
		const directionChanged = direction !== this.currentDirection;
		const transitionMs =
			typeof config.transitionMs === 'number' && config.transitionMs >= 0
				? config.transitionMs
				: DEFAULT_TRANSITION_MS;
		this.transitionDurationMs = transitionMs;
		const playState = config.playState ?? 'running';
		const restart =
			sequenceChanged || triggerChanged || directionChanged || startAt !== this.lastStartAt;
		if (restart) {
			this.transitionFrom =
				allowTransition && transitionMs > 0 && playState === 'running' && this.lastPoses.size > 0
					? this.lastPoses
					: null;
			this.transitionElapsed = 0;
			this.player.load({ sequence, playback: config.playback, direction, startAt });
			this.syncCurrentPoses();
		} else {
			if (transitionMs === 0) {
				this.transitionFrom = null;
			}
			if (playbackChanged) {
				this.player.setPlayback(config.playback);
				this.syncCurrentPoses();
			}
		}

		this.sequence = sequence;
		this.playbackSignature = incomingSignature;
		this.currentDirection = direction;
		this.holdOnComplete = Boolean(config.holdOnComplete);
		this.lastTrigger = config.trigger;
		this.lastStartAt = startAt;

		this.currentPlayState = playState;

		switch (playState) {
			case 'running':
				this.player.play();
				this.completionSettled = false;
				if (!this.player.isPlaying()) {
					this.transitionFrom = null;
					this.settleCompletedPlayback();
				}
				break;
			case 'paused':
				this.player.pause();
				this.syncCurrentPoses();
				this.completionSettled = true;
				break;
		}
	}

	stop(): void {
		this.sequence = null;
		this.playbackSignature = null;
		this.currentDirection = 1;
		this.currentPlayState = 'idle';
		this.lastTrigger = undefined;
		this.holdOnComplete = false;
		this.transitionFrom = null;
		this.lastPoses.clear();
		this.player.stop();
		this.store.clear();
		this.completionSettled = true;
	}

	needsAnimationFrame(): boolean {
		return this.currentPlayState === 'running' && this.player.isPlaying();
	}

	isTransitioning(): boolean {
		return this.transitionFrom != null;
	}

	getElapsed(): number {
		return this.player.getElapsed();
	}

	sampleNativeTime(elapsed: number): void {
		this.player.seek(elapsed);
		if (this.player.isComplete() && !this.holdOnComplete) {
			this.lastPoses.clear();
			return;
		}
		this.lastPoses = new Map(this.player.getCurrentPoses());
	}

	update(deltaMs: number): boolean {
		if (this.player.update(deltaMs)) {
			this.transitionElapsed += Math.max(0, deltaMs);
			if (!this.player.isPlaying()) {
				this.transitionFrom = null;
			}
			this.syncCurrentPoses();
		}

		if (!this.player.isPlaying()) {
			this.settleCompletedPlayback();
		}

		return this.needsAnimationFrame();
	}

	private settleCompletedPlayback(): void {
		if (this.completionSettled) {
			return;
		}
		if (this.currentPlayState === 'running' && this.holdOnComplete && this.player.hasActivePose()) {
			this.syncCurrentPoses();
		} else {
			this.store.clear();
			this.transitionFrom = null;
			this.lastPoses.clear();
		}
		this.completionSettled = true;
	}

	private syncCurrentPoses(): void {
		const poses = this.player.getCurrentPoses();
		const nextPoses = new Map<AnimationPart, PartPose>();
		const parts = new Set<AnimationPart>(poses.keys());

		if (this.transitionFrom) {
			for (const part of this.transitionFrom.keys()) {
				parts.add(part);
			}
		}

		let progress = 1;
		if (this.transitionFrom && this.transitionDurationMs > 0) {
			const elapsed = this.transitionElapsed;
			if (elapsed >= this.transitionDurationMs) {
				this.transitionFrom = null;
			} else {
				progress = clamp({ value: elapsed / this.transitionDurationMs, min: 0, max: 1 });
			}
		}

		const eased = smoothstep(progress);
		for (const part of parts) {
			const targetPose = poses.get(part);
			// Flip a reflected grip during the fastest part of a crossfade.
			// Authored keyframe timing remains discrete within each sequence.
			const blendedPose =
				this.transitionFrom && progress < 1
					? interpolatePartPose({
							from: this.transitionFrom.get(part),
							to: targetPose,
							eased,
							atDestination: progress >= 0.5,
						})
					: targetPose;
			if (blendedPose) {
				nextPoses.set(part, blendedPose);
			}
		}

		this.store.setPoses(nextPoses);
		this.lastPoses = nextPoses;
	}
}
