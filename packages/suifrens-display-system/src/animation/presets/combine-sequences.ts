// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type {
	AnimationKeyframe,
	AnimationPart,
	AnimationSequence,
} from '../../types/animation.type.js';

type SequenceWithHold = {
	sequence: AnimationSequence;
	hold?: number;
};

// Joined sequences share their boundary pose. A single key at each seam
// prevents the first frame after a hold from selecting a different pose.
export function combineSequences({
	name,
	items,
}: {
	name: string;
	items: Array<SequenceWithHold>;
}): AnimationSequence {
	const tracks = new Map<AnimationPart, Array<AnimationKeyframe>>();
	let duration = 0;
	for (const { sequence, hold = 0 } of items) {
		for (const { part, keyframes } of sequence.tracks) {
			const frames = tracks.get(part) ?? [];
			if (frames.at(-1)?.at === duration) {
				frames.pop();
			}
			for (const frame of keyframes) {
				frames.push({ ...frame, at: duration + frame.at });
			}
			tracks.set(part, frames);
		}
		duration += sequence.duration + hold;
		for (const frames of tracks.values()) {
			const last = frames.at(-1);
			if (last && last.at < duration) {
				frames.push({ ...last, at: duration });
			}
		}
	}
	return {
		name,
		duration,
		tracks: Array.from(tracks, ([part, keyframes]) => ({ part, keyframes })),
	};
}
