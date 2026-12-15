// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SUIFREN_GESTURES, SUIFREN_SKINS } from '@sugarcasino/suifrens-display-system/attributes';
import { COLORS } from '@sugarcasino/suifrens-display-system/colors';
import { ALL_EXPRESSIONS } from '@sugarcasino/suifrens-display-system/expressions';

export const gestureControl = {
	control: { type: 'select' as const },
	options: ['none', ...SUIFREN_GESTURES],
	mapping: { none: undefined },
};

export const expressionControl = { control: 'select', options: ALL_EXPRESSIONS } as const;

export const imageControls = {
	gesture: gestureControl,
	detail: { control: 'select', options: ['full', 'head'] },
} as const;

const paletteControl = {
	control: { type: 'select', labels: COLORS },
	options: Object.keys(COLORS),
} as const;

export const characterControls = {
	...imageControls,
	expression: expressionControl,
	skin: { control: 'select', options: SUIFREN_SKINS },
	mainColor: paletteControl,
	secondaryColor: paletteControl,
} as const;
