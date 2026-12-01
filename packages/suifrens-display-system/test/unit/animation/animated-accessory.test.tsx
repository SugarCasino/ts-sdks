// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { act, createRef, forwardRef, memo, type ReactElement, type Ref } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnimatedAccessory } from '../../../src/animation/AnimatedAccessory.js';
import { AnimationStore } from '../../../src/animation/animation-store.js';
import * as animationContext from '../../../src/animation/AnimationContext.js';
import { ANIMATION_PART_ATTRIBUTE } from '../../../src/constants/animation-attributes.js';
import { useAnimatedPartTransform } from '../../../src/hooks/use-animated-part-transform.js';
import { createTestRoot } from '../../helpers/react-dom.js';

let view: ReturnType<typeof createTestRoot>;
beforeEach(() => {
	view = createTestRoot();
	vi.spyOn(animationContext, 'useAnimationStore').mockReturnValue(null);
});
afterEach(async () => {
	await view.unmount();
});

function Part({ base }: { base: string }) {
	const transform = useAnimatedPartTransform('head', base);
	return <g data-part transform={transform} />;
}

function RefPropShape({ ref: elementRef }: { ref: Ref<SVGGElement> }) {
	return <g ref={elementRef} data-inner />;
}

describe('AnimatedAccessory', () => {
	it('base transforms update without a provider and after leaving a legacy animation store', async () => {
		const store = new AnimationStore();
		Object.defineProperty(store, 'usesDirectDomTransforms', { value: false });
		await view.render(
			<svg>
				<Part base="matrix(1,0,0,1,10,20)" />
			</svg>,
		);
		expect(view.container.querySelector('[data-part]')?.getAttribute('transform')).toBe(
			'matrix(1,0,0,1,10,20)',
		);
		vi.spyOn(animationContext, 'useAnimationStore').mockReturnValue(store);
		await view.render(
			<svg>
				<Part base="matrix(1,0,0,1,10,20)" />
			</svg>,
		);
		await act(async () => {
			store.setPose('head', { translate: { x: 1, y: 2 } });

			await Promise.resolve();
		});
		const animated = view.container.querySelector('[data-part]')?.getAttribute('transform');
		expect(animated).not.toBe('matrix(1,0,0,1,10,20)');
		await view.render(
			<svg>
				<Part base="matrix(1,0,0,1,30,40)" />
			</svg>,
		);
		expect(view.container.querySelector('[data-part]')?.getAttribute('transform')).not.toBe(
			animated,
		);
		vi.spyOn(animationContext, 'useAnimationStore').mockReturnValue(null);
		await view.render(
			<svg>
				<Part base="matrix(1,0,0,1,50,60)" />
			</svg>,
		);
		expect(view.container.querySelector('[data-part]')?.getAttribute('transform')).toBe(
			'matrix(1,0,0,1,50,60)',
		);
		await act(async () => {
			store.setPose('head', { rotate: 90 });

			await Promise.resolve();
		});
		expect(view.container.querySelector('[data-part]')?.getAttribute('transform')).toBe(
			'matrix(1,0,0,1,50,60)',
		);
	});

	it('direct DOM mode returns the current base transform', async () => {
		const store = new AnimationStore();
		vi.spyOn(animationContext, 'useAnimationStore').mockReturnValue(store);
		await view.render(
			<svg>
				<Part base="translate(10,20)" />
			</svg>,
		);
		await view.render(
			<svg>
				<Part base="translate(30,40)" />
			</svg>,
		);
		expect(view.container.querySelector('[data-part]')?.getAttribute('transform')).toBe(
			'translate(30,40)',
		);
	});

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

	it('a transformed accessory root is detected without falling back to the wrong part', async () => {
		const store = new AnimationStore();
		vi.spyOn(animationContext, 'useAnimationStore').mockReturnValue(store);
		await view.render(
			<svg>
				<AnimatedAccessory fallbackPart="head">
					<g
						data-fin
						transform="matrix(2.9166107177734375, 0, 0, 2.9166107177734375, 1181.8,460.1)"
					/>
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
			const cleanup = store.registerElement('head', element);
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
