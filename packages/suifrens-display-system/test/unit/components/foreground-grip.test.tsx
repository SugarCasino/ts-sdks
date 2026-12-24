// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AnimatedAccessory } from '../../../src/animation/AnimatedAccessory.js';
import { AnimationStore } from '../../../src/animation/animation-store.js';
import * as animationContext from '../../../src/animation/AnimationContext.js';
import { AccessoryRendererProvider } from '../../../src/components/accessories/AccessorySlot.js';
import { KitArtwork } from '../../../src/components/accessories/KitArtwork.js';
import { BullsharkImage } from '../../../src/components/bullshark/BullsharkImage.js';
import { CapyImage } from '../../../src/components/capy/CapyImage.js';
import { ANIMATION_PART_ATTRIBUTE } from '../../../src/constants/data-attributes.js';
import { buildRunnerAccessories } from '../../../src/helpers/kits/runner-kit.js';
import type {
	AccessoryMetadata,
	AccessoryRendererProps,
} from '../../../src/types/accessory.type.js';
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

const singlet = buildRunnerAccessories().find(({ name }) => name === 'runner singlet')!;

function RacerAccessory(props: AccessoryRendererProps) {
	if (props.accessory.name === singlet.name) {
		return <KitArtwork {...props} />;
	}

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
						<AccessoryRendererProvider renderer={RacerAccessory}>
							<Renderer
								attributes={{ ...attributes, earShape: 'default', finStyle: 'classic' }}
								accessoriesByType={{ object: cup, torso: singlet }}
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
					.querySelector('g[transform]')!;
				const object = view.container.querySelector('[data-cup]')!;
				const sleeve = view.container.querySelector('#runner-singlet-near-sleeve')!;
				expect(sleeve).not.toBeNull();
				expect(arm).not.toBeNull();
				expect(arm.compareDocumentPosition(sleeve) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
				const base = arm.getAttribute('transform');
				for (const rotate of [35, 70, 50, 75, 55, 60]) {
					act(() => {
						store.setPoses(new Map([['leftArm', { rotate }]]));
					});
					expect(arm.getAttribute('transform')).not.toBe(base);
					expect(sleeve.getAttribute('transform')).toBe(arm.getAttribute('transform'));
					const palm = point(arm, 34, 137);
					const grip = point(object, 1100, 2120);
					expect(Math.hypot(palm.x - grip.x, palm.y - grip.y)).toBeLessThan(3);
				}
				await render(false);
				const detached = arm.getAttribute('transform');
				act(() => {
					store.setPoses(new Map([['leftArm', { rotate: 0 }]]));
				});
				expect(arm.getAttribute('transform')).toBe(detached);
			} finally {
				await view.unmount();
			}
		},
	);
});
