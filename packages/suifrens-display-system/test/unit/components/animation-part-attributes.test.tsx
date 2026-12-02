// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnimationStore } from '../../../src/animation/animation-store.js';
import { ANIMATION_PART_ATTRIBUTE } from '../../../src/constants/animation-attributes.js';
import { SuiFrenImage as EmbeddedSuiFrenImage } from '../../../src/embed.js';
import { isAnimationPart, PART_BASE_TRANSFORMS } from '../../../src/helpers/animation/parts.js';
import { SuiFrenImage } from '../../../src/index.js';
import type { AnimationPart } from '../../../src/types/animation.type.js';
import type { SuiFrenAttributes } from '../../../src/types/suifren.type.js';
import { createTestRoot } from '../../helpers/react-dom.js';

const colors = {
	mainColor: '6fbbee',
	secondaryColor: 'e6fbff',
	skin: 'dalmation',
	expression: 'happy',
} as const;
const LIMBS = ['body', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'] as const;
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
