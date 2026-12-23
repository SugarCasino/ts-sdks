// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { DEFERRED_PRESETS } from '../../generated/presets/catalogues.js';
import { normalizePlayback } from '../../helpers/animation/normalize-playback.js';
import type { AnimationSequence, PlaybackOptions } from '../../types/animation.type.js';
import { CORE_PRESET_SEQUENCES } from './core.js';

/** Names of the built-in core and deferred animation presets. */
export type AnimationPresetName =
	| keyof typeof CORE_PRESET_SEQUENCES
	| keyof typeof DEFERRED_PRESETS;

const PRESETS: Record<AnimationPresetName, AnimationSequence> = {
	...CORE_PRESET_SEQUENCES,
	...DEFERRED_PRESETS,
};

export function getPresetSequence(name: AnimationPresetName): AnimationSequence {
	return PRESETS[name];
}

/** Total playback time, or null when the preset repeats forever. */
export function getPresetDurationMs({
	preset,
	playback,
}: {
	preset: AnimationPresetName;
	playback?: PlaybackOptions;
}): number | null {
	const { iterations, speed } = normalizePlayback(playback);
	if (!Number.isFinite(iterations)) {
		return null;
	}
	return (getPresetSequence(preset).duration / speed) * iterations;
}
