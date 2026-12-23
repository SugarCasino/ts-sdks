// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizePlayback } from '../helpers/animation/normalize-playback.js';
import { writeSequencePoses } from '../helpers/animation/pose-interpolation.js';
import type {
	AnimationPart,
	AnimationSequence,
	NormalizedPlayback,
	PartPose,
	PlaybackOptions,
	PlaybackSign,
	SequenceBoundary,
} from '../types/animation.type.js';

type SequenceLoad = {
	sequence: AnimationSequence;
	playback: PlaybackOptions | undefined;
	direction: PlaybackSign;
	startAt: SequenceBoundary;
};

export class SequencePlayer {
	private sequence: AnimationSequence | null = null;
	private playback: NormalizedPlayback = normalizePlayback();
	private direction: PlaybackSign = 1;
	private playing = false;
	private currentPoses = new Map<AnimationPart, PartPose>();
	private elapsed = 0;

	load({ sequence, playback, direction, startAt }: SequenceLoad): void {
		this.sequence = sequence;
		this.playback = normalizePlayback(playback);
		this.direction = direction;
		const origin = direction === 1 ? 'start' : 'end';
		this.elapsed = startAt === origin ? 0 : sequence.duration;
		this.playing = false;
		this.recalculate();
	}

	play(): void {
		this.playing = !this.isComplete();
	}

	pause(): void {
		this.playing = false;
	}

	stop(): void {
		this.playing = false;
		this.sequence = null;
		this.elapsed = 0;
		this.currentPoses.clear();
	}

	isPlaying(): boolean {
		return this.playing;
	}

	setPlayback(playback?: PlaybackOptions): void {
		this.playback = normalizePlayback(playback);
		this.recalculate();
	}

	getElapsed(): number {
		return this.elapsed;
	}

	isComplete(): boolean {
		return this.elapsed >= this.endTime();
	}

	private endTime(): number {
		const duration = this.sequence?.duration ?? 0;
		return duration > 0 ? duration * this.playback.iterations : 0;
	}

	hasActivePose(): boolean {
		return this.currentPoses.size > 0;
	}

	update(deltaMs: number): boolean {
		if (!this.playing) {
			return false;
		}

		this.seek(this.elapsed + Math.max(0, deltaMs) * this.playback.speed);
		return true;
	}

	seek(elapsed: number): void {
		this.elapsed = Math.min(elapsed, this.endTime());
		if (this.isComplete()) {
			this.playing = false;
		}
		this.recalculate();
	}

	getCurrentPoses(): Map<AnimationPart, PartPose> {
		return this.currentPoses;
	}

	private recalculate(): void {
		if (!this.sequence) {
			return;
		}

		// Keep the full timeline in authored milliseconds, just like WAAPI currentTime.
		// A frame can cross several boundaries. Only the final pass includes its endpoint.
		const { duration } = this.sequence;
		let time = 0;
		if (duration > 0) {
			const pass = Math.min(
				Math.floor(this.elapsed / duration),
				Math.ceil(this.playback.iterations) - 1,
			);
			const reverse = (this.direction === -1) !== (this.playback.alternate && pass % 2 === 1);
			const local = this.elapsed - pass * duration;
			time = reverse ? duration - local : local;
		}

		this.currentPoses.clear();
		writeSequencePoses({ sequence: this.sequence, time, target: this.currentPoses });
	}
}
