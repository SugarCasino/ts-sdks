// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCESSORIES } from '../../../src/accessories/index.js';
import { AnimationStore } from '../../../src/animation/animation-store.js';
import {
	ANIMATION_PART_ATTRIBUTE,
	GESTURE_ATTRIBUTE,
} from '../../../src/constants/data-attributes.js';
import { SuiFrenImage as EmbeddedSuiFrenImage } from '../../../src/embed.js';
import { isAnimationPart, PART_BASE_TRANSFORMS } from '../../../src/helpers/animation/parts.js';
import { buildRunnerAccessories } from '../../../src/helpers/kits/runner-kit.js';
import { SuiFrenImage } from '../../../src/index.js';
import type { AnimationPart } from '../../../src/types/animation.type.js';
import type { SuiFrenAttributes } from '../../../src/types/suifren.type.js';
import { multiplyMatrix, parseMatrix } from '../../../src/utils/matrix.js';
import { createTestRoot } from '../../helpers/react-dom.js';

const colors = {
	mainColor: '6fbbee',
	secondaryColor: 'e6fbff',
	skin: 'dalmation',
	expression: 'happy',
} as const;

const LIMBS = ['body', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'] as const;
const OUTFIT = ACCESSORIES.filter(
	({ name }) => name === 'business shirt' || name === 'business slacks',
);

const BODIES = [
	['capy', { ...colors, earShape: 'default' }, LIMBS],
	['bullshark', { ...colors, finStyle: 'classic' }, [...LIMBS, 'tail', 'fin']],
] satisfies Array<[string, SuiFrenAttributes, ReadonlyArray<AnimationPart>]>;

// Nostrils sit on the head; every other base transform is named after its part.
const PART_BY_BASE_TRANSFORM = new Map<string, AnimationPart>(
	Object.entries(PART_BASE_TRANSFORMS).flatMap(([key, transform]) => {
		const part = key === 'nostrils' ? 'head' : key;
		return isAnimationPart(part) ? [[transform, part] as const] : [];
	}),
);

function render(markup: string) {
	const container = document.createElement('div');
	container.innerHTML = markup;
	return container;
}

// happy-dom rejects `finished` when an animation is cancelled on unmount; browsers mark it handled.
function stubElementAnimate() {
	const animate = vi.fn<() => unknown>(() => ({
		currentTime: 0,
		startTime: null,
		playState: 'running',
		finished: new Promise<void>(() => {}),
		cancel: vi.fn<() => void>(),
		pause: vi.fn<() => void>(),
		play: vi.fn<() => void>(),
	}));
	Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
}

describe('animation part attributes', () => {
	const originalAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
	afterEach(() => {
		vi.restoreAllMocks();
		if (originalAnimate) {
			Object.defineProperty(Element.prototype, 'animate', originalAnimate);
		} else {
			Reflect.deleteProperty(Element.prototype, 'animate');
		}
	});

	it.each(
		BODIES.flatMap(([name, attributes, parts]) => [
			[`root ${name}`, SuiFrenImage, attributes, parts] as const,
			[`embedded ${name}`, EmbeddedSuiFrenImage, attributes, parts] as const,
		]),
	)('a %s render names every native part group with its part', (_, Renderer, attributes, parts) => {
		const container = render(renderToStaticMarkup(<Renderer attributes={attributes} />));
		const named = Array.from(container.querySelectorAll(`[${ANIMATION_PART_ATTRIBUTE}]`));
		expect(new Set(named.map((element) => element.getAttribute(ANIMATION_PART_ATTRIBUTE)))).toEqual(
			new Set(parts),
		);
		const nativeGroups = Array.from(container.querySelectorAll('g[transform]')).filter((group) =>
			PART_BY_BASE_TRANSFORM.has(group.getAttribute('transform')!),
		);
		expect(nativeGroups.length).toBeGreaterThan(0);
		for (const group of nativeGroups) {
			expect(group.getAttribute(ANIMATION_PART_ATTRIBUTE)).toBe(
				PART_BY_BASE_TRANSFORM.get(group.getAttribute('transform')!),
			);
		}
		for (const part of parts) {
			expect(
				nativeGroups.filter((group) => group.getAttribute(ANIMATION_PART_ATTRIBUTE) === part)
					.length,
			).toBeGreaterThan(0);
		}
	});

	it.each(BODIES.map(([name, attributes]) => [name, attributes] as const))(
		'names each %s sleeve at its arm pivot and preserves distinct fallback parts',
		async (_, attributes) => {
			const image = (
				<>
					<div data-inline>
						<EmbeddedSuiFrenImage attributes={attributes} accessories={OUTFIT} />
					</div>
					<div data-external>
						<SuiFrenImage attributes={attributes} accessories={OUTFIT} />
					</div>
				</>
			);
			const view = createTestRoot();
			try {
				await view.render(image);
				for (const container of [render(renderToStaticMarkup(image)), view.container]) {
					for (const arm of ['leftArm', 'rightArm'] as const) {
						const selector = `[${ANIMATION_PART_ATTRIBUTE}="${arm}"]`;
						const sleeve = container.querySelector(`[data-inline] svg svg ${selector}`);
						expect(sleeve?.getAttribute('transform')).toBe(PART_BASE_TRANSFORMS[arm]);
						expect(sleeve?.parentElement?.closest(selector)).toBeNull();
						expect(
							container.querySelector(`[data-external] ${selector} :is(use, image)`),
						).not.toBeNull();
					}
					const slacks = `[data-inline] [${ANIMATION_PART_ATTRIBUTE}="body"] svg [${ANIMATION_PART_ATTRIBUTE}="leftLeg"]`;
					expect(container.querySelector(slacks)).not.toBeNull();
				}
			} finally {
				await view.unmount();
			}
		},
	);

	it.each(
		BODIES.flatMap(([species, attributes]) =>
			(['point', 'thumbs_up', 'thumbs_down'] as const).map(
				(gesture) => [species, gesture, attributes] as const,
			),
		),
	)('moves the %s sleeve and the %s arm together exactly once', async (_, gesture, attributes) => {
		stubElementAnimate();
		const register = vi.spyOn(AnimationStore.prototype, 'registerElement');
		const view = createTestRoot();
		try {
			const props = {
				attributes,
				gesture,
				animation: { preset: 'idle', playState: 'paused' } as const,
			};
			await view.render(
				<>
					<EmbeddedSuiFrenImage {...props} accessories={OUTFIT} />
					<SuiFrenImage
						{...props}
						accessories={buildRunnerAccessories({ color: '#abcdef', number: 7 })}
					/>
					<SuiFrenImage {...props} accessories={OUTFIT} />
				</>,
			);
			const arms = view.container.querySelectorAll(`[${GESTURE_ATTRIBUTE}="${gesture}"]`);
			expect(arms).toHaveLength(3);
			const pivot = `[${ANIMATION_PART_ATTRIBUTE}="leftArm"][transform]`;
			for (const arm of [arms[0]!, arms[1]!]) {
				expect(arm.querySelector(pivot)?.getAttribute('transform')).toBe(
					PART_BASE_TRANSFORMS.leftArm,
				);
			}
			expect(arms[2]!.querySelector('use, image')).not.toBeNull();
			const base = parseMatrix(PART_BASE_TRANSFORMS.leftArm)!;
			for (const arm of arms) {
				const [hand, sleeve] = arm.children;
				const handMatrix = parseMatrix(hand?.getAttribute('transform'))!;
				const offset = parseMatrix(sleeve?.getAttribute('transform'))!;
				multiplyMatrix(offset, base).forEach((value, i) => {
					expect(value).toBeCloseTo(handMatrix[i]!, 2);
				});
			}
			const targets = register.mock.calls
				.filter(([{ part }]) => part === 'leftArm')
				.map(([{ element }]) => element);
			expect(targets).toEqual([...arms]);
		} finally {
			await view.unmount();
		}
	});

	it.each(BODIES)('animation targets the named %s part groups', async (_, attributes, parts) => {
		stubElementAnimate();
		const register = vi.spyOn(AnimationStore.prototype, 'registerElement');
		const view = createTestRoot();
		try {
			await view.render(
				<EmbeddedSuiFrenImage
					attributes={attributes}
					animation={{ preset: 'idle', playState: 'paused' }}
				/>,
			);
			const store = register.mock.contexts[0];
			expect.assert(store instanceof AnimationStore);
			const targets = store.getAnimationTargets();
			for (const { part, element } of targets) {
				expect(element?.getAttribute(ANIMATION_PART_ATTRIBUTE)).toBe(part);
			}
			const nativeGroups = Array.from(view.container.querySelectorAll('g[transform]')).filter(
				(group) => PART_BY_BASE_TRANSFORM.has(group.getAttribute('transform')!),
			);
			const targetElements = targets.map(({ element }) => element);
			for (const group of nativeGroups) {
				expect(targetElements).toContain(group);
			}
			expect(new Set(targets.map(({ part }) => part))).toEqual(new Set(parts));
		} finally {
			await view.unmount();
		}
	});
});
