// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { AccessorySlots, SuiFrenAccessory } from '../../types/accessory.type.js';
import type { AnimationConfig } from '../../types/animation-config.type.js';

// Outfits whose cuff reaches past the wrist and would cover a gesturing hand.
const LONG_CUFF_OUTFITS = new Set(['wizard robe']);

// Wings straddle the body. Individual shoes take precedence over a paired accessory.
export function getAccessoryLayers(
	accessories: AccessorySlots,
): Record<'wings' | 'back' | 'feet', SuiFrenAccessory | undefined> {
	const back = accessories['back'];
	const hasWings = back?.category === 'wings';
	return {
		wings: hasWings ? back : undefined,
		back: hasWings ? undefined : back,
		feet: accessories['rightFeet'] || accessories['leftFeet'] ? undefined : accessories['feet'],
	};
}

export function shouldRenderMicrophoneArmInForeground(
	animation: AnimationConfig | null,
	accessoriesByType?: AccessorySlots,
): boolean {
	const objectAccessory = accessoriesByType?.['object'];
	if (
		objectAccessory?.renderOptions.foreground === true &&
		objectAccessory.renderOptions.animationPart === 'leftArm'
	) {
		return true;
	}
	if (objectAccessory?.name !== 'microphone' || !animation) {
		return false;
	}

	if ('preset' in animation) {
		return animation.preset === 'talkMicrophone';
	}

	return animation.sequence.name === 'talkMicrophone';
}

export function hasLongCuff({ torso, body }: AccessorySlots): boolean {
	return [torso, body].some((outfit) => outfit != null && LONG_CUFF_OUTFITS.has(outfit.name));
}
