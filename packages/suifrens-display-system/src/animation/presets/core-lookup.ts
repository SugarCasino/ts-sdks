// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { AnimationPresetCatalogue, AnimationSequence } from '../../types/animation.type.js';
import { CORE_PRESET_SEQUENCES } from './core.js';
import type { AnimationPresetName } from './index.js';

export function getCorePresetSequence(name: AnimationPresetName): AnimationSequence | undefined {
	const presets: AnimationPresetCatalogue = CORE_PRESET_SEQUENCES;
	return presets[name];
}
