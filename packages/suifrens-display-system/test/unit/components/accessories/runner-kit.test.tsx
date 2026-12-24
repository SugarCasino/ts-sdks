// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnimationStore } from '../../../../src/animation/animation-store.js';
import * as animationContext from '../../../../src/animation/AnimationContext.js';
import { AccessoryRendererProvider } from '../../../../src/components/accessories/AccessorySlot.js';
import { KitArtwork } from '../../../../src/components/accessories/KitArtwork.js';
import { CapyImage } from '../../../../src/components/capy/CapyImage.js';
import {
	buildRunnerAccessories,
	resolveRunnerKit,
} from '../../../../src/helpers/kits/runner-kit.js';
import { createTestRoot } from '../../../helpers/react-dom.js';

let view: ReturnType<typeof createTestRoot> | undefined;

afterEach(async () => {
	await view?.unmount();
	view = undefined;
});

describe('Runner kit', () => {
	it('validates kit inputs and keeps fins and ears visible', () => {
		expect(resolveRunnerKit({ color: 'url(bad)', number: 0 })).toEqual({
			color: '#ef8fae',
			number: 1,
			mirrorBib: false,
		});
		expect(resolveRunnerKit({ color: '#12abef', number: 99, mirrorBib: true })).toEqual({
			color: '#12abef',
			number: 99,
			mirrorBib: true,
		});
		for (const item of buildRunnerAccessories({ color: '#123456', number: 9 })) {
			expect(item.renderOptions.kit).toMatchObject({ type: 'runner', number: 9 });
			expect(item.renderOptions.showEars).toBe(true);
			expect(item.renderOptions.showFin).toBe(true);
		}
	});
	it.each(['capy', 'bullshark'] as const)(
		'%s runner sleeves follow their own shoulder while sharing the shirt color',
		async (species) => {
			view = createTestRoot();
			const store = new AnimationStore();
			vi.spyOn(animationContext, 'useAnimationStore').mockReturnValue(store);
			const shirt = buildRunnerAccessories({ color: '#123456', number: 9 }).find(
				({ name }) => name === 'runner singlet',
			)!;
			await view.render(
				<svg>
					<KitArtwork accessory={shirt} species={species} layer="left" />
					<KitArtwork accessory={shirt} species={species} layer="body" />
					<KitArtwork accessory={shirt} species={species} layer="right" />
				</svg>,
			);
			const far = view.container.querySelector<SVGElement>('#runner-singlet-far-sleeve')!;
			const near = view.container.querySelector<SVGElement>('#runner-singlet-near-sleeve')!;
			const shirtBody = view.container.querySelector('#runner-singlet-body')!;
			expect(far.dataset['suifrenAnimationPart']).toBe('rightArm');
			expect(near.dataset['suifrenAnimationPart']).toBe('leftArm');
			expect(far.querySelector('[fill="#123456"]')).not.toBeNull();
			expect(near.querySelector('[fill="#123456"]')).not.toBeNull();
			expect(shirtBody.querySelector('text')?.textContent).toBe('9');

			const farAtRest = far.getAttribute('transform');
			const nearAtRest = near.getAttribute('transform');
			const torsoAtRest = shirtBody.getAttribute('transform');
			act(() => {
				store.setPoses(new Map([['leftArm', { rotate: 28 }]]));
			});
			const nearInStride = near.getAttribute('transform');
			expect(nearInStride).not.toBe(nearAtRest);
			expect(far.getAttribute('transform')).toBe(farAtRest);

			act(() => {
				store.setPoses(
					new Map([
						['leftArm', { rotate: 28 }],
						['rightArm', { rotate: -25 }],
					]),
				);
			});
			expect(far.getAttribute('transform')).not.toBe(farAtRest);
			expect(near.getAttribute('transform')).toBe(nearInStride);
			expect(shirtBody.getAttribute('transform')).toBe(torsoAtRest);
		},
	);

	it.each(['runner shorts', 'runner shoes'])(
		'%s registers both legs independently in the native animation store',
		async (name) => {
			view = createTestRoot();
			const store = new AnimationStore();
			vi.spyOn(animationContext, 'useAnimationStore').mockReturnValue(store);
			const accessory = buildRunnerAccessories().find((item) => item.name === name)!;
			await view.render(
				<svg>
					<KitArtwork accessory={accessory} species="bullshark" />
				</svg>,
			);
			const front = view.container.querySelector('[id$="frontleg"]')!;
			const back = view.container.querySelector('[id$="backleg"]')!;
			const frontBefore = front.getAttribute('transform');
			const backBefore = back.getAttribute('transform');
			await act(async () => {
				store.setPoses(new Map([['leftLeg', { rotate: 24 }]]));

				await Promise.resolve();
			});
			expect(front.getAttribute('transform')).not.toBe(frontBefore);
			expect(back.getAttribute('transform')).toBe(backBefore);
			await act(async () => {
				store.setPoses(
					new Map([
						['leftLeg', { rotate: 24 }],
						['rightLeg', { rotate: -24 }],
					]),
				);

				await Promise.resolve();
			});
			expect(back.getAttribute('transform')).not.toBe(backBefore);
		},
	);

	// Each extracted limb must retain its own clipping definition: animated wrappers
	// and generated external SVG symbols can move or render a leg independently.
	it('shoe details keep local, distinct clip targets for every racer and limb', async () => {
		view = createTestRoot();
		const accessory = buildRunnerAccessories().find((item) => item.name === 'runner shoes')!;
		await view.render(
			<svg>
				{(['capy', 'bullshark'] as const).map((species) => (
					<KitArtwork key={species} accessory={accessory} species={species} />
				))}
			</svg>,
		);
		const legs = view.container.querySelectorAll('[id^="runner-shoes-"]');
		expect(legs).toHaveLength(4);
		const ids = new Set<string>();
		for (const leg of legs) {
			const definition = leg.querySelector('clipPath')!;
			const id = definition.getAttribute('id')!;
			expect(ids.has(id)).toBe(false);
			ids.add(id);
			expect(leg.querySelector('[clip-path]')?.getAttribute('clip-path')).toBe(`url(#${id})`);
		}
	});

	it.each(['full', 'head'] as const)(
		'capy %s ribbon crosses both ear roots in the foreground without reaching the muzzle',
		async (detail) => {
			view = createTestRoot();
			const headband = buildRunnerAccessories().find((item) => item.name === 'runner headband')!;
			await view.render(
				<svg>
					<AccessoryRendererProvider renderer={KitArtwork}>
						<CapyImage
							detail={detail}
							attributes={{
								mainColor: 'a87c4c',
								secondaryColor: 'd5cbb1',
								skin: 'basic',
								expression: 'happy',
								earShape: 'default',
							}}
							accessoriesByType={{ head: headband }}
						/>
					</AccessoryRendererProvider>
				</svg>,
			);
			const bands = view.container.querySelectorAll('#runner-headband-head');
			expect(bands).toHaveLength(1);
			const band = bands.item(0);
			const coordinates = Array.from(
				band
					.querySelector('path')!
					.getAttribute('d')!
					.matchAll(/-?\d+(?:\.\d+)?/gu),
				([value]) => Number(value),
			);
			// The short wrap rises just beyond the far ear; the muzzle starts much farther right.
			expect(Math.max(...coordinates)).toBeLessThan(250);
			const ear = view.container.querySelector(
				'g[transform="matrix(2.9166107177734375, 0, 0, 2.9166107177734375, 746.1,619.15)"]',
			)!;
			expect(ear).not.toBeNull();
			expect(ear.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
			const farEar = view.container.querySelector(
				'g[transform="matrix(2.9166107177734375, 0, 0, 2.9166107177734375, 1097.75,348.85)"]',
			)!;
			expect(farEar).not.toBeNull();
			expect(farEar.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		},
	);

	it('changing shoe color registers the replacement SVG legs for animation', async () => {
		view = createTestRoot();
		const store = new AnimationStore();
		vi.spyOn(animationContext, 'useAnimationStore').mockReturnValue(store);

		for (const color of ['#123456', '#654321']) {
			const shoes = buildRunnerAccessories({ color }).find((item) => item.name === 'runner shoes');
			expect.assert(shoes);
			// oxlint-disable-next-line no-await-in-loop -- Render both colors on the same root in order to test SVG replacement.
			await view.render(
				<svg>
					<KitArtwork accessory={shoes} species="capy" fallbackPart="rightLeg" />
				</svg>,
			);
			const front = view.container.querySelector('#runner-shoes-frontleg')!;
			expect(front.querySelector(`[stroke="${color}"]`)).not.toBeNull();
			expect(
				store
					.getAnimationTargets()
					.filter((target) => target.part === 'leftLeg')
					.map((target) => target.element),
			).toEqual([front]);
		}
	});
});
