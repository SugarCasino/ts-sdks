// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SUIFREN_GESTURES } from '../constants/gestures.js';

export type SuiFrenGesture = (typeof SUIFREN_GESTURES)[number];

export interface SuiFrenGestureProps {
	gesture?: SuiFrenGesture | undefined;
}
