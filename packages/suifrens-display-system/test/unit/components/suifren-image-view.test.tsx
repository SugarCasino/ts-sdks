// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCESSORIES, getAccessoriesByType } from '../../../src/accessories/index.js';
import { AnimationStore } from '../../../src/animation/animation-store.js';
import * as waapi from '../../../src/animation/waapi-backend.js';
import { ANIMATION_PART_ATTRIBUTE } from '../../../src/constants/data-attributes.js';
import { SuiFrenImage as EmbeddedSuiFrenImage } from '../../../src/embed.js';
import { SuiFrenImage } from '../../../src/index.js';
import type { SuiFrenAttributes } from '../../../src/types/suifren.type.js';
import { createTestRoot } from '../../helpers/react-dom.js';

beforeEach(() => {
	vi.spyOn(waapi, 'startWaapiAnimation').mockReturnValue({ handled: false });
});

const attributes = {
	mainColor: '6fbbee',
	secondaryColor: 'e6fbff',
	skin: 'basic',
	expression: 'happy',
} as const;

const capy = { ...attributes, earShape: 'default' } satisfies SuiFrenAttributes;
const bullshark = { ...attributes, finStyle: 'classic' } satisfies SuiFrenAttributes;

function renderIncognito(character: SuiFrenAttributes) {
	return renderToStaticMarkup(<EmbeddedSuiFrenImage attributes={character} incognito />);
}

let view: ReturnType<typeof createTestRoot> | undefined;

afterEach(async () => {
	await view?.unmount();
	view = undefined;
});

describe('SuiFren image view', () => {
	it.each([
		['embedded', EmbeddedSuiFrenImage],
		['assets', SuiFrenImage],
	] as const)('species changes rebuild animation registrations for %s', async (_name, Renderer) => {
		view = createTestRoot();
		const register = vi.spyOn(AnimationStore.prototype, 'registerElement');
		await view.render(
			<Renderer attributes={capy} animation={{ preset: 'idle', playState: 'idle' }} />,
		);
		const capyStore = register.mock.contexts[0];
		expect.assert(capyStore instanceof AnimationStore);
		register.mockClear();
		await view.render(
			<Renderer attributes={bullshark} animation={{ preset: 'idle', playState: 'idle' }} />,
		);
		expect(register.mock.calls.length).toBeGreaterThan(0);
		expect(register.mock.contexts[0]).not.toBe(capyStore);
		const bullsharkStore = register.mock.contexts[0];
		expect.assert(bullsharkStore instanceof AnimationStore);
		const finTargets = bullsharkStore.getAnimationTargets().filter(({ part }) => part === 'fin');
		expect(finTargets.length).toBeGreaterThan(0);
		for (const { element } of finTargets) {
			expect(element?.isConnected).toBe(true);
			expect(element?.getAttribute(ANIMATION_PART_ATTRIBUTE)).toBe('fin');
		}
		register.mockClear();
		await view.render(
			<Renderer attributes={capy} animation={{ preset: 'idle', playState: 'idle' }} />,
		);
		expect(register.mock.calls.length).toBeGreaterThan(0);
		const restoredStore = register.mock.contexts[0];
		expect.assert(restoredStore instanceof AnimationStore);
		expect(restoredStore.getAnimationTargets().some(({ part }) => part === 'fin')).toBe(false);
	});

	it.each([
		['embedded', EmbeddedSuiFrenImage],
		['assets', SuiFrenImage],
	] as const)('%s uses an explicit SVG instead of the catalogue cap', async (_name, Renderer) => {
		const cap = ACCESSORIES.find((item) => item.name === 'baseball cap');
		expect.assert(cap);
		const assetSrc = '/custom-cap.svg';
		view = createTestRoot();
		await view.render(
			<Renderer
				attributes={capy}
				accessories={[{ ...cap, renderOptions: { ...cap.renderOptions, assetSrc } }]}
			/>,
		);
		expect(view.container.querySelector('image')?.getAttribute('href')).toBe(assetSrc);
	});

	it.each([SuiFrenImage, EmbeddedSuiFrenImage])(
		'renders a custom accessory with only visual fields',
		async (Renderer) => {
			const hat = {
				name: 'custom hat',
				type: 'head',
				category: 'hats',
				renderOptions: { assetSrc: '/custom.svg' },
			} as const;
			view = createTestRoot();
			await view.render(<Renderer attributes={capy} accessories={[hat]} />);
			expect(view.container.querySelector('image')?.getAttribute('href')).toBe('/custom.svg');
		},
	);

	it.each(
		(['cheetah', 'fox', 'snake', 'stripes'] as const).flatMap((skin) => [
			['capy', skin, capy] as const,
			['bullshark', skin, bullshark] as const,
		]),
	)('an incognito %s hides its %s patterns', (_name, skin, character) => {
		expect(renderIncognito({ ...character, skin })).toBe(renderIncognito(character));
	});

	it('draws the external trousers over the shirt, like the embedded artwork', () => {
		const outfit = ACCESSORIES.filter(({ name }) => ['blue jeans', 'stripe shirt'].includes(name));
		const markup = renderToStaticMarkup(<SuiFrenImage attributes={capy} accessories={outfit} />);
		const symbols = Array.from(
			markup.matchAll(/(blue-jeans|stripe-shirt)[^"#]*#(body|leftLeg|rightLeg)"/gu),
			([, name, part]) => `${name} ${part}`,
		);
		expect(symbols).toEqual([
			'blue-jeans body',
			'stripe-shirt body',
			'blue-jeans rightLeg',
			'blue-jeans body',
			'blue-jeans leftLeg',
		]);
	});

	it('slot lookup preserves catalogue metadata and returns undefined for empty slots', () => {
		const slots = getAccessoriesByType(ACCESSORIES.filter((item) => item.name === 'baseball cap'));
		expect(slots['head']?.price).toBe(2000000000);
		expect(slots['feet']).toBeUndefined();
		expect(slots['constructor']).toBeUndefined();
	});

	it('projects horizontal motion onto the ground until the sequence changes', async () => {
		view = createTestRoot();
		const projectedShadow = () =>
			view?.container.querySelector(`g[${ANIMATION_PART_ATTRIBUTE}="body"] > ellipse`)
				?.parentElement;
		const sequence = { duration: 100, tracks: [] };
		const register = vi.spyOn(AnimationStore.prototype, 'registerElement');
		await view.render(
			<EmbeddedSuiFrenImage
				attributes={capy}
				shadow
				animation={{ sequence: { ...sequence, shadow: 'projected' }, playState: 'paused' }}
			/>,
		);
		const store = register.mock.contexts[0];
		expect.assert(store instanceof AnimationStore);
		store.setPoses(new Map([['body', { translate: { x: 25, y: 0 } }]]));
		expect(projectedShadow()?.getAttribute('transform')).toBe('matrix(1, 0, 0, 1, 100, 0)');
		await view.render(
			<EmbeddedSuiFrenImage
				attributes={capy}
				shadow
				animation={{ sequence: { ...sequence, name: 'death' } }}
			/>,
		);
		expect(projectedShadow()).toBeUndefined();
	});

	it.each(['death', 'death2', 'death3'] as const)(
		'%s uses a projected shadow after resolving the preset',
		async (preset) => {
			view = createTestRoot();
			const projectedShadow = () =>
				view?.container.querySelector(`g[${ANIMATION_PART_ATTRIBUTE}="body"] > ellipse`);
			await view.render(<EmbeddedSuiFrenImage attributes={capy} shadow animation={{ preset }} />);
			await vi.waitFor(() => {
				expect(projectedShadow()).toBeTruthy();
			});
			await view.render(
				<EmbeddedSuiFrenImage
					attributes={capy}
					shadow
					animation={{ preset: 'knockdown', transitionMs: 0 }}
				/>,
			);
			expect(projectedShadow()).toBeNull();
		},
	);

	it('an airborne shadow stays grounded and follows body height through takeoff and landing', async () => {
		view = createTestRoot();
		const register = vi.spyOn(AnimationStore.prototype, 'registerAirborneShadow');
		const animation = { preset: 'jump', playState: 'paused' } as const;
		await view.render(<EmbeddedSuiFrenImage attributes={bullshark} animation={animation} />);
		const target = register.mock.calls[0]?.[0];
		const store = register.mock.contexts[0];
		expect.assert(target);
		expect.assert(store instanceof AnimationStore);
		expect(target.querySelector('ellipse')).toBeNull();

		await view.render(<EmbeddedSuiFrenImage attributes={bullshark} animation={animation} shadow />);
		expect(target.querySelector('ellipse')).toBeTruthy();
		const groundPosition = target.parentElement?.getAttribute('transform');
		store.setPoses(new Map([['body', { translate: { x: 0, y: -26 } }]]));
		expect(target.getAttribute('transform')).toBe('scale(0.74)');
		expect(Number(target.getAttribute('opacity'))).toBeLessThan(1);
		expect(target.parentElement?.getAttribute('transform')).toBe(groundPosition);

		store.clear();
		expect(target.getAttribute('transform')).toBe('scale(1)');
		expect(target.getAttribute('opacity')).toBe('1');
	});
});
