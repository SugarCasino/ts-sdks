// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnimatedAccessory } from '../../../src/animation/AnimatedAccessory.js';
import { AnimationStore } from '../../../src/animation/animation-store.js';
import * as animationContext from '../../../src/animation/AnimationContext.js';
import { ANIMATION_PART_ATTRIBUTE } from '../../../src/constants/data-attributes.js';
import { createTestRoot } from '../../helpers/react-dom.js';

let view: ReturnType<typeof createTestRoot>;

beforeEach(() => {
	view = createTestRoot();
	vi.spyOn(animationContext, 'useAnimationStore').mockReturnValue(null);
});

afterEach(async () => {
	await view.unmount();
});

function Shape() {
	return <g data-shape />;
}

describe('AnimatedAccessory', () => {
	it('wraps a component in a group that carries the animated part', async () => {
		await view.render(
			<svg>
				<AnimatedAccessory fallbackPart="head">
					<Shape />
				</AnimatedAccessory>
			</svg>,
		);
		const wrapper = view.container.querySelector('[data-shape]')?.parentElement;
		expect(wrapper?.tagName).toBe('g');
		expect(wrapper?.getAttribute(ANIMATION_PART_ATTRIBUTE)).toBe('head');
	});

	it('a named group animates as its own part instead of the fallback', async () => {
		const store = new AnimationStore();
		vi.spyOn(animationContext, 'useAnimationStore').mockReturnValue(store);
		await view.render(
			<svg>
				<AnimatedAccessory fallbackPart="head">
					<g>
						<g data-fin {...{ [ANIMATION_PART_ATTRIBUTE]: 'fin' }} />
						<g {...{ [ANIMATION_PART_ATTRIBUTE]: 'unknown' }} />
					</g>
				</AnimatedAccessory>
			</svg>,
		);
		const targets = store.getAnimationTargets();
		expect(targets).toHaveLength(1);
		expect(targets[0]?.part).toBe('fin');
		expect(targets[0]?.element).toBe(view.container.querySelector('[data-fin]'));
		await view.render(null);
		expect(store.getAnimationTargets()).toHaveLength(0);
	});

	it.each([
		['manual registration', 'accessory'],
		['accessory', 'manual registration'],
	] as const)(
		'shares the original base transform when releasing %s before %s',
		async (first, last) => {
			const store = new AnimationStore();
			vi.spyOn(animationContext, 'useAnimationStore').mockReturnValue(store);
			await view.render(
				<svg>
					<AnimatedAccessory fallbackPart="head">
						<g data-fallback transform="matrix(1, 0, 0, 1, 10, 20)" />
					</AnimatedAccessory>
				</svg>,
			);
			const element = view.container.querySelector<SVGGraphicsElement>('[data-fallback]')!;
			store.setPoses(new Map([['head', { translate: { x: 5, y: 0 } }]]));
			const cleanup = store.registerElement({ part: 'head', element });
			expect(store.getAnimationTargets()).toHaveLength(1);
			store.clear();
			expect(element.getAttribute('transform')).toBe('matrix(1, 0, 0, 1, 10, 20)');
			store.setPoses(new Map([['head', { translate: { x: 5, y: 0 } }]]));
			const animatedTransform = element.getAttribute('transform');
			expect(animatedTransform).not.toBe('matrix(1, 0, 0, 1, 10, 20)');
			const release = { 'manual registration': cleanup, accessory: () => view.render(null) };
			await release[first]();
			expect(store.getAnimationTargets()).toHaveLength(1);
			expect(element.getAttribute('transform')).toBe(animatedTransform);
			await release[last]();
			expect(store.getAnimationTargets()).toHaveLength(0);
			expect(element.getAttribute('transform')).toBe('matrix(1, 0, 0, 1, 10, 20)');
		},
	);
});
