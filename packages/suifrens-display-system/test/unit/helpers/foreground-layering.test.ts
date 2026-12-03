// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { shouldRenderMicrophoneArmInForeground } from '../../../src/helpers/accessories/accessory-layers.js';
import type { AccessoryMetadata } from '../../../src/types/accessory.type.js';

const cup: AccessoryMetadata = {
	type: 'object',
	name: 'sprint cup',
	category: 'award',
	collection: 'race',
	description: '',
	price: 0,
	quantity: null,
	renderOptions: { animationPart: 'leftArm', foreground: true },
};

describe('Foreground layer selection', () => {
	it('foreground left-hand objects retain the gripping arm layer, including static held poses', () => {
		expect(shouldRenderMicrophoneArmInForeground(null, { object: cup })).toBe(true);
		expect(
			shouldRenderMicrophoneArmInForeground(null, {
				object: { ...cup, renderOptions: { animationPart: 'leftArm' } },
			}),
		).toBe(false);
		expect(
			shouldRenderMicrophoneArmInForeground(null, {
				object: { ...cup, renderOptions: { animationPart: 'rightArm', foreground: true } },
			}),
		).toBe(false);
		expect(shouldRenderMicrophoneArmInForeground(null)).toBe(false);
	});
});
