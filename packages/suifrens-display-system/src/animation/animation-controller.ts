// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizePlayback } from '../helpers/animation/normalize-playback.js';
import { interpolatePartPose } from '../helpers/animation/pose-interpolation.js';
import type {
	AnimationConfig,
	AnimationPart,
	AnimationSequence,
	PartPose,
	PlaybackOptions,
	PlayState,
} from '../types/animation.type.js';
import { clamp } from '../utils/clamp.js';
import type { AnimationStore } from './animation-store.js';
import { SequencePlayer } from './sequence-player.js';

const DEFAULT_TRANSITION_MS = 140;

function playbackSignature(playback?: PlaybackOptions): string {
	const { iterations, alternate, speed } = normalizePlayback(playback);
	return `${iterations}|${alternate ? 1 : 0}|${speed}`;
}

const nowMs = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

export class AnimationController {
	private readonly store: AnimationStore;
	private readonly player = new SequencePlayer();
	private sequence: AnimationSequence | null = null;
	private playbackSignature: string | null = null;
	private currentDirection: 1 | -1 = 1;
	private currentPlayState: PlayState = 'idle';
	private lastTrigger: string | number | undefined;
	private holdOnComplete = false;
	private transitionFrom: Map<AnimationPart, PartPose> | null = null;
	private transitionStartedAt = 0;
	private transitionDurationMs = DEFAULT_TRANSITION_MS;
	private lastPoses = new Map<AnimationPart, PartPose>();
	private completionSettled = true;

	constructor(store: AnimationStore) {
		this.store = store;
	}

	applyConfig(config: AnimationConfig | null): void {
		if (!config?.sequence) {
			this.stop();
			return;
		}

		const { sequence } = config;
		const direction: 1 | -1 = config.direction === 'reverse' ? -1 : 1;
		const startAt = config.startAt ?? (direction === -1 ? 'end' : 'start');
		const incomingSignature = playbackSignature(config.playback);
		const sequenceChanged = this.sequence !== sequence;
		const playbackChanged = this.playbackSignature !== incomingSignature;
		const triggerChanged = config.trigger != null && config.trigger !== this.lastTrigger;
		const directionChanged = direction !== this.currentDirection;
		const transitionMs =
			typeof config.transitionMs === 'number' && config.transitionMs >= 0
				? config.transitionMs
				: DEFAULT_TRANSITION_MS;
		this.transitionDurationMs = transitionMs;
		const playState = config.playState ?? 'running';
		const shouldTransition =
			transitionMs > 0 &&
			playState !== 'idle' &&
			playState !== 'stopped' &&
			(sequenceChanged || triggerChanged || directionChanged) &&
			this.lastPoses.size > 0;

		if (shouldTransition) {
			this.transitionFrom = new Map(this.lastPoses);
			this.transitionStartedAt = nowMs();
		} else if (transitionMs === 0) {
			this.transitionFrom = null;
		}

		if (sequenceChanged) {
			this.player.load(sequence, config.playback, { direction, startAt });
		} else {
			if (playbackChanged) {
				this.player.setPlayback(config.playback);
			}
			if (directionChanged) {
				this.player.setDirection(direction, true, startAt);
			}
		}

		if (triggerChanged) {
			this.player.restart(startAt);
			this.syncCurrentPoses();
		} else if (sequenceChanged || playbackChanged || directionChanged) {
			this.syncCurrentPoses();
		}

		this.sequence = sequence;
		this.playbackSignature = incomingSignature;
		this.currentDirection = direction;
		this.holdOnComplete = Boolean(config.holdOnComplete);
		this.lastTrigger = config.trigger;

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
			default:
				this.player.stop(true);
				this.player.setDirection(direction, true, startAt);
				this.store.clear();
				this.transitionFrom = null;
				this.lastPoses.clear();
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

	update(deltaMs: number): boolean {
		if (this.player.update(deltaMs)) {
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
			const elapsed = nowMs() - this.transitionStartedAt;
			if (elapsed >= this.transitionDurationMs) {
				this.transitionFrom = null;
			} else {
				progress = clamp(elapsed / this.transitionDurationMs, 0, 1);
			}
		}

		const eased = progress * progress * (3 - 2 * progress);
		for (const part of parts) {
			const targetPose = poses.get(part);
			const blendedPose =
				this.transitionFrom && progress < 1
					? interpolatePartPose(this.transitionFrom.get(part), targetPose, eased)
					: targetPose;
			if (blendedPose) {
				nextPoses.set(part, blendedPose);
			}
		}

		this.store.setPoses(nextPoses);
		this.lastPoses = nextPoses;
	}
}
