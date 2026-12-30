// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export { normalizePlayback } from '../helpers/animation/normalize-playback.js';
export { ANIMATION_PART_PIVOTS } from '../helpers/animation/parts.js';
export { sampleAnimationSequence } from '../helpers/animation/pose-interpolation.js';
export { clamp } from '../utils/clamp.js';
export { nowMs } from '../utils/now.js';
export {
	type AnimationPresetName,
	getPresetDurationMs,
	getPresetSequence,
} from './presets/index.js';
export type { AnimationConfig } from '../types/animation-config.type.js';
export type {
	AnimationDirection,
	AnimationKeyframe,
	AnimationPart,
	AnimationSequence,
	AnimationShadow,
	AnimationTrack,
	EasingName,
	NormalizedPlayback,
	PartPose,
	PlayState,
	PlaybackOptions,
} from '../types/animation.type.js';
