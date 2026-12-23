// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expectTypeOf, it } from 'vitest';
import type { AnimationPresetName } from '@sugarcasino/suifrens-display-system/animation';
import type {
	BullsharkAttributes,
	CapyAttributes,
	SuiFrenAppearance,
} from '@sugarcasino/suifrens-display-system/attributes';

describe('Published SuiFrens types', () => {
	it('published appearance type contains the shared species fields', () => {
		expectTypeOf<Omit<CapyAttributes, 'earShape'>>().toEqualTypeOf<SuiFrenAppearance>();
		expectTypeOf<Omit<BullsharkAttributes, 'finStyle'>>().toEqualTypeOf<SuiFrenAppearance>();
	});

	it('published preset names include core and deferred presets without accepting arbitrary strings', () => {
		expectTypeOf<
			| 'walk'
			| 'walkLite'
			| 'idle'
			| 'walkJumpSit'
			| 'punch'
			| 'death3'
			| 'sprint'
			| 'wave'
			| 'sitRelaxed'
		>().toExtend<AnimationPresetName>();
		expectTypeOf<string>().not.toExtend<AnimationPresetName>();
		expectTypeOf<'wakl'>().not.toExtend<AnimationPresetName>();
	});
});
