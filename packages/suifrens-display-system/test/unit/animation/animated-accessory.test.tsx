// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { createRef, forwardRef, memo, type ReactElement, type Ref } from 'react';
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

function RefPropShape({ ref: elementRef }: { ref: Ref<SVGGElement> }) {
	return <g ref={elementRef} data-inner />;
}

describe('AnimatedAccessory', () => {
	it('React 19 callback refs are preserved on rerender and cleared on detach', async () => {
		const ref = vi.fn<(element: SVGGElement | null) => void>();
		const errors = vi.spyOn(console, 'error');
		await view.render(
			<svg>
				<AnimatedAccessory fallbackPart="head">
					<g ref={ref} data-accessory />
				</AnimatedAccessory>
			</svg>,
		);
		const element = view.container.querySelector('[data-accessory]');
		expect(ref).toHaveBeenCalledExactlyOnceWith(element);
		await view.render(
			<svg>
				<AnimatedAccessory fallbackPart="head">
					<g ref={ref} data-accessory />
				</AnimatedAccessory>
			</svg>,
		);
		expect(ref).toHaveBeenLastCalledWith(element);
		expect(view.container.querySelector('[data-accessory]')).toBe(element);
		await view.render(null);
		expect(ref).toHaveBeenLastCalledWith(null);
		expect(errors).not.toHaveBeenCalled();
	});

	it('object refs and forwarded refs still reach the SVG element', async () => {
		const ref = createRef<SVGGElement>();
		const Shape = forwardRef<SVGGElement>(function Shape(_props, forwardedRef) {
			return <g ref={forwardedRef} data-forwarded />;
		});
		await view.render(
			<svg>
				<AnimatedAccessory>
					<Shape ref={ref} />
				</AnimatedAccessory>
			</svg>,
		);
		expect(ref.current).toBe(view.container.querySelector('[data-forwarded]'));
		await view.render(null);
		expect(ref.current).toBeNull();
	});

	it('nested memo wrappers preserve forwarded SVG refs without an extra group', async () => {
		const ref = createRef<SVGGElement>();
		const Shape = memo(
			memo(forwardRef<SVGGElement>((_props, forwardedRef) => <g ref={forwardedRef} data-memo />)),
		);
		await view.render(
			<svg>
				<AnimatedAccessory fallbackPart="head">
					<Shape ref={ref} />
				</AnimatedAccessory>
			</svg>,
		);
		expect(ref.current).toBe(view.container.querySelector('[data-memo]'));
		expect(ref.current?.parentElement?.tagName).toBe('svg');
		await view.render(null);
		expect(ref.current).toBeNull();
	});

	it('React 18 element-shaped refs remain supported without accessing a deprecated getter', async () => {
		const ref = vi.fn<(element: SVGElement | null) => void>();
		const child = <g data-legacy />;
		const legacyChild = { ...child, ref } as ReactElement & { ref: Ref<SVGElement> };
		await view.render(
			<svg>
				<AnimatedAccessory>{legacyChild}</AnimatedAccessory>
			</svg>,
		);
		expect(ref).toHaveBeenCalledExactlyOnceWith(view.container.querySelector('[data-legacy]'));
		await view.render(null);
		expect(ref).toHaveBeenLastCalledWith(null);
	});

	it('an unchanged object ref follows replacement of the child key', async () => {
		const ref = createRef<SVGGElement>();
		await view.render(
			<svg>
				<AnimatedAccessory>
					<g ref={ref} key="first" data-first />
				</AnimatedAccessory>
			</svg>,
		);
		const first = ref.current;
		await view.render(
			<svg>
				<AnimatedAccessory>
					<g ref={ref} key="second" data-second />
				</AnimatedAccessory>
			</svg>,
		);
		expect(ref.current).toBe(view.container.querySelector('[data-second]'));
		expect(ref.current).not.toBe(first);
		await view.render(null);
		expect(ref.current).toBeNull();
	});

	it('a function component receiving a React 19 ref prop keeps its own ref target', async () => {
		const ref = createRef<SVGGElement>();

		await view.render(
			<svg>
				<AnimatedAccessory fallbackPart="head">
					<RefPropShape ref={ref} />
				</AnimatedAccessory>
			</svg>,
		);
		expect(ref.current).toBe(view.container.querySelector('[data-inner]'));
		expect(ref.current?.parentElement?.getAttribute(ANIMATION_PART_ATTRIBUTE)).toBe('head');
		await view.render(null);
		expect(ref.current).toBeNull();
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
			store.setPose('head', { translate: { x: 5, y: 0 } });
			const cleanup = store.registerElement({ part: 'head', element });
			expect(store.getAnimationTargets()).toHaveLength(1);
			store.clear();
			expect(element.getAttribute('transform')).toBe('matrix(1, 0, 0, 1, 10, 20)');
			store.setPose('head', { translate: { x: 5, y: 0 } });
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
