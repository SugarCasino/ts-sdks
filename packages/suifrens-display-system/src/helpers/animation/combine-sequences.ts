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

export function combineSequences(name: string, items: Array<SequenceWithHold>): AnimationSequence {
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
