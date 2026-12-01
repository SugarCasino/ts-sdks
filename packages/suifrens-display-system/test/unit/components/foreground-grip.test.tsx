// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AnimatedAccessory } from '../../../src/animation/AnimatedAccessory.js';
import { AnimationStore } from '../../../src/animation/animation-store.js';
import * as animationContext from '../../../src/animation/AnimationContext.js';
import { AccessoryRendererProvider } from '../../../src/components/accessories/AccessorySlot.js';
import { BullsharkImage } from '../../../src/components/bullshark/BullsharkImage.js';
import { CapyImage } from '../../../src/components/capy/CapyImage.js';
import {
	ANIMATION_PART_ATTRIBUTE,
	TRANSFORMED_GROUP_SELECTOR,
} from '../../../src/constants/animation-attributes.js';
import type { AccessoryMetadata } from '../../../src/types/accessory.type.js';
import { parseMatrix } from '../../../src/utils/matrix.js';
import { createTestRoot } from '../../helpers/react-dom.js';

const cup: AccessoryMetadata = {
	type: 'object',
	name: 'cup',
	category: 'award',
	collection: 'race',
	description: '',
	price: 0,
	quantity: null,
	renderOptions: { animationPart: 'leftArm', foreground: true },
};
const attributes = {
	mainColor: 'a87c4c' as const,
	secondaryColor: 'd5cbb1' as const,
	skin: 'basic' as const,
	expression: 'happy' as const,
};
function HeldCup() {
	return (
		<AnimatedAccessory fallbackPart="leftArm">
			<g data-cup="true" />
		</AnimatedAccessory>
	);
}
function point(element: Element, x: number, y: number) {
	const [a, b, c, d, e, f] = parseMatrix(element.getAttribute('transform'))!;
	return { x: a * x + c * y + e, y: b * x + d * y + f };
}
describe('Foreground grip', () => {
	it.each([
		['capy', CapyImage],
		['bullshark', BullsharkImage],
	] as const)(
		'%s re-registers its foreground gripping hand when victory replaces the resting arm',
		async (_species, Renderer) => {
			const view = createTestRoot();
			const store = new AnimationStore();
			vi.spyOn(animationContext, 'useAnimationStore').mockReturnValue(store);
			const render = (foreground: boolean) =>
				view.render(
					<svg>
						<AccessoryRendererProvider renderer={HeldCup}>
							<Renderer
								attributes={{ ...attributes, earShape: 'default', finStyle: 'classic' }}
								accessoriesByType={{ object: cup }}
								renderMicrophoneArmInForeground={foreground}
							/>
						</AccessoryRendererProvider>
					</svg>,
				);
			try {
				await render(false);
				await render(true);
				const arm = view.container
					.querySelectorAll(`[${ANIMATION_PART_ATTRIBUTE}="leftArm"]`)
					.item(1)
					.querySelector(TRANSFORMED_GROUP_SELECTOR)!;
				const object = view.container.querySelector('[data-cup]')!;
				expect(arm).not.toBeNull();
				const base = arm.getAttribute('transform');
				for (const rotate of [35, 70, 50, 75, 55, 60]) {
					act(() => {
						store.setPose('leftArm', { rotate });
					});
					expect(arm.getAttribute('transform')).not.toBe(base);
					const palm = point(arm, 34, 137);
					const grip = point(object, 1100, 2120);
					expect(Math.hypot(palm.x - grip.x, palm.y - grip.y)).toBeLessThan(3);
				}
				await render(false);
				const detached = arm.getAttribute('transform');
				act(() => {
					store.setPose('leftArm', { rotate: 0 });
				});
				expect(arm.getAttribute('transform')).toBe(detached);
			} finally {
				await view.unmount();
			}
		},
	);
});
