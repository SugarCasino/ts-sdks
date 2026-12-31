// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SUIFREN_GESTURES, SUIFREN_SKINS } from '@sugarcasino/suifrens-display-system/attributes';
import { COLORS } from '@sugarcasino/suifrens-display-system/colors';
import { ALL_EXPRESSIONS } from '@sugarcasino/suifrens-display-system/expressions';

const GESTURE_CONTROL = {
	control: { type: 'select' as const },
	options: ['none', ...SUIFREN_GESTURES],
	mapping: { none: undefined },
};

export const EXPRESSION_CONTROL = { control: 'select', options: ALL_EXPRESSIONS } as const;

export const IMAGE_CONTROLS = {
	gesture: GESTURE_CONTROL,
	detail: { control: 'select', options: ['full', 'head'] },
} as const;

const PALETTE_CONTROL = {
	control: { type: 'select', labels: COLORS },
	options: Object.keys(COLORS),
} as const;

export const CHARACTER_CONTROLS = {
	...IMAGE_CONTROLS,
	expression: EXPRESSION_CONTROL,
	skin: { control: 'select', options: SUIFREN_SKINS },
	mainColor: PALETTE_CONTROL,
	secondaryColor: PALETTE_CONTROL,
} as const;
