// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { PartPose } from '../../types/animation.type.js';

const MIN_AIRBORNE_SHADOW_SCALE = 0.4;
const HEIGHT_FOR_FULL_SCALE_LOSS = 100;

// Pose translations use negative y above ground. Keep a faint footprint at large heights.
export function airborneShadowStyle(pose?: PartPose) {
	const height = Math.max(0, -(pose?.translate?.y ?? 0));
	const scale = Math.max(MIN_AIRBORNE_SHADOW_SCALE, 1 - height / HEIGHT_FOR_FULL_SCALE_LOSS);
	return { transform: `scale(${scale})`, opacity: scale * scale };
}
