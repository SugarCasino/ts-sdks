// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type {
	AnimationPart,
	AnimationSequence,
	AnimationTrack,
	PartPose,
} from '../../types/animation.type.js';
import { clamp } from '../../utils/clamp.js';
import { getEasing } from '../../utils/easing.js';

type PoseBlend = {
	from: PartPose | undefined;
	to: PartPose | undefined;
	eased: number;
	atDestination: boolean;
};

function blendScaleAxis({
	start,
	end,
	eased,
}: {
	start: number;
	end: number;
	eased: number;
}): number {
	if (start * end < 0) {
		return eased < 0.5 ? start : end;
	}
	return start + (end - start) * eased;
}

export function interpolatePartPose({
	from,
	to,
	eased,
	atDestination,
}: PoseBlend): PartPose | undefined {
	const hasRotate = from?.rotate != null || to?.rotate != null;
	const hasTranslate = Boolean(from?.translate ?? to?.translate);
	const hasScale = Boolean(from?.scale ?? to?.scale);
	const armRoll = (atDestination ? to : from)?.armRoll;

	if (!hasRotate && !hasTranslate && !hasScale && armRoll == null) {
		return undefined;
	}

	const pose: PartPose = {};

	if (armRoll != null) {
		pose.armRoll = armRoll;
	}

	if (hasRotate) {
		const start = from?.rotate ?? 0;
		const end = to?.rotate ?? 0;
		pose.rotate = start + (end - start) * eased;
	}

	if (hasTranslate) {
		const start = from?.translate ?? { x: 0, y: 0 };
		const end = to?.translate ?? { x: 0, y: 0 };
		pose.translate = {
			x: start.x + (end.x - start.x) * eased,
			y: start.y + (end.y - start.y) * eased,
		};
	}

	if (hasScale) {
		const start = from?.scale ?? { x: 1, y: 1 };
		const end = to?.scale ?? { x: 1, y: 1 };
		const startX = start.x ?? 1;
		const startY = start.y ?? 1;
		const endX = end.x ?? 1;
		const endY = end.y ?? 1;
		pose.scale = {
			x: blendScaleAxis({ start: startX, end: endX, eased }),
			y: blendScaleAxis({ start: startY, end: endY, eased }),
		};
	}

	return pose;
}

// Exact keyframes must be as safe to edit as interpolated samples. Some
// presets reuse a neutral pose across tracks and even across sequences.
function copyPose(pose: PartPose): PartPose {
	const copy = { ...pose };
	if (pose.translate) {
		copy.translate = { ...pose.translate };
	}
	if (pose.scale) {
		copy.scale = { ...pose.scale };
	}
	return copy;
}

export function interpolatePose({ keyframes }: AnimationTrack, time: number): PartPose | undefined {
	if (keyframes.length === 0) {
		return undefined;
	}

	const lastFrame = keyframes.at(-1);
	if ((lastFrame?.at ?? 0) <= 0) {
		return lastFrame && copyPose(lastFrame.pose);
	}

	let previous = keyframes[0];
	let next = lastFrame;

	for (const frame of keyframes) {
		if (frame.at <= time) {
			previous = frame;
		}
		if (frame.at >= time) {
			next = frame;
			break;
		}
	}

	if (!previous || !next) {
		return undefined;
	}

	if (next.at === previous.at) {
		return copyPose(next.pose);
	}

	const localProgress = (time - previous.at) / (next.at - previous.at);
	const easing = getEasing(next.ease ?? previous.ease);
	const eased = easing(clamp({ value: localProgress, min: 0, max: 1 }));

	// Exact keyframe times return their own pose above. Easing only moves the joints between them.
	return (
		interpolatePartPose({ from: previous.pose, to: next.pose, eased, atDestination: false }) ?? {}
	);
}

export function interpolateSequencePoses({
	sequence,
	time,
}: {
	sequence: AnimationSequence;
	time: number;
}): Map<AnimationPart, PartPose> {
	return writeSequencePoses({
		sequence,
		time: clamp({ value: time, min: 0, max: sequence.duration }),
		target: new Map<AnimationPart, PartPose>(),
	});
}

/** Writes each track's pose at `time` (unclamped) into `target` and returns it. */
export function writeSequencePoses({
	sequence,
	time,
	target,
}: {
	sequence: AnimationSequence;
	time: number;
	target: Map<AnimationPart, PartPose>;
}): Map<AnimationPart, PartPose> {
	for (const track of sequence.tracks) {
		const pose = interpolatePose(track, time);
		if (pose) {
			target.set(track.part, pose);
		}
	}
	return target;
}
