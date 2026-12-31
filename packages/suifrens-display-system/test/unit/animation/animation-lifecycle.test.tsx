// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCESSORIES } from '../../../src/accessories/index.js';
import { AnimatedAccessory } from '../../../src/animation/AnimatedAccessory.js';
import { AnimationController } from '../../../src/animation/animation-controller.js';
import { AnimationStore } from '../../../src/animation/animation-store.js';
import { AnimationProvider } from '../../../src/animation/AnimationContext.js';
import { AnimatedGroundShadow } from '../../../src/components/GroundShadow.js';
import { ANIMATION_PART_ATTRIBUTE } from '../../../src/constants/data-attributes.js';
import { SuiFrenImage as EmbeddedSuiFrenImage } from '../../../src/embed.js';
import { PART_BASE_TRANSFORMS } from '../../../src/helpers/animation/parts.js';
import { SuiFrenImage } from '../../../src/index.js';
import type { AccessoryMetadata } from '../../../src/types/accessory.type.js';
import type { AnimationConfig } from '../../../src/types/animation-config.type.js';
import type { AnimationSequence } from '../../../src/types/animation.type.js';
import type { SuiFrenAttributes } from '../../../src/types/suifren.type.js';
import { parseMatrix } from '../../../src/utils/matrix.js';
import { createTestRoot } from '../../helpers/react-dom.js';

const bodyTransform = 'matrix(2.9166107177734375,0,0,2.9166107177734375,956.5,1516.1)';
const finTransform = 'matrix(2.9166107177734375,0,0,2.9166107177734375,1181.8,460.1)';

const animation = {
	sequence: {
		duration: 1000,
		tracks: [
			{
				part: 'body',
				keyframes: [
					{ at: 0, pose: { rotate: 0 } },
					{ at: 1000, pose: { rotate: 20 } },
				],
			},
		],
	},
	playback: { iterations: 'infinite' },
} satisfies AnimationConfig;

function Outfit({ outfit }: { outfit?: string }) {
	return (
		<svg>
			<AnimationProvider animation={animation}>
				<AnimatedAccessory fallbackPart="body">
					<g data-body transform={bodyTransform} />
				</AnimatedAccessory>
				{outfit != null && (
					<AnimatedAccessory>
						<g key={outfit}>
							<g data-limb transform={finTransform} {...{ [ANIMATION_PART_ATTRIBUTE]: 'fin' }} />
						</g>
					</AnimatedAccessory>
				)}
			</AnimationProvider>
		</svg>
	);
}

function fakeAnimation() {
	return {
		currentTime: 0,
		playbackRate: 1,
		startTime: null as number | null,
		playState: 'running',
		finished: new Promise<void>(() => {}),
		cancel: vi.fn<() => void>(),
		pause: vi.fn<() => void>(),
		play: vi.fn<() => void>(),
	};
}

function mockElementAnimations() {
	const effects = new Map<Element, ReturnType<typeof fakeAnimation>>();
	const keyframes = new Map<Element, Array<Keyframe>>();
	const animate = vi.fn<
		(this: Element, frames: Array<Keyframe>) => ReturnType<typeof fakeAnimation>
	>(function (this: Element, frames) {
		const effect = fakeAnimation();
		effects.set(this, effect);
		keyframes.set(this, frames);
		return effect;
	});
	Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
	return { effects, animate, keyframes };
}

const grip = (armRoll: boolean, rotate: number): AnimationSequence => ({
	duration: 500,
	tracks: [{ part: 'leftArm', keyframes: [{ at: 0, pose: { rotate, armRoll } }] }],
});

describe('accessory playback lifecycle', () => {
	let view: ReturnType<typeof createTestRoot>;
	const originalAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
	afterEach(async () => {
		await view.unmount();
		vi.unstubAllGlobals();
		if (originalAnimate) {
			Object.defineProperty(Element.prototype, 'animate', originalAnimate);
		} else {
			Reflect.deleteProperty(Element.prototype, 'animate');
		}
	});

	const colors = {
		mainColor: '6fbbee',
		secondaryColor: 'e6fbff',
		skin: 'basic',
		expression: 'happy',
	} as const;

	const travel: AnimationSequence = {
		duration: 1000,
		tracks: [
			{
				part: 'body',
				keyframes: [
					{ at: 0, pose: { translate: { x: 0, y: 0 } } },
					{ at: 1000, pose: { translate: { x: 100, y: 0 } } },
				],
			},
		],
	};

	function renderTravel(config: AnimationConfig) {
		return view.render(
			<svg>
				<AnimationProvider animation={config}>
					<AnimatedAccessory fallbackPart="body">
						<g data-travel />
					</AnimatedAccessory>
				</AnimationProvider>
			</svg>,
		);
	}

	it('changes native cadence and pauses in place, then cuts on an explicit zero-blend restart', async () => {
		const { effects, animate } = mockElementAnimations();
		view = createTestRoot();
		const config = { sequence: travel, transitionMs: 0 };
		await renderTravel(config);
		const body = view.container.querySelector('[data-travel]')!;
		const clock = effects.get(body.parentElement!)!;
		const limb = effects.get(body)!;
		clock.currentTime = limb.currentTime = 317;
		await renderTravel({ ...config, playback: { speed: 1.6 } });
		await renderTravel({ ...config, playState: 'paused', playback: { speed: 1.6 } });
		await renderTravel({ ...config, playback: { speed: 0.8 } });
		expect(animate).toHaveBeenCalledTimes(2);
		for (const effect of [clock, limb]) {
			expect(effect.currentTime).toBe(317);
			expect(effect.playbackRate).toBe(0.8);
			expect(effect.pause).toHaveBeenCalledOnce();
			expect(effect.play).toHaveBeenCalledOnce();
		}
		await renderTravel({ ...config, trigger: 1 });
		expect(clock.cancel).toHaveBeenCalledOnce();
		expect(effects.get(body)?.currentTime).toBe(0);
	});

	it('blends from a live native pose, freezes mid-blend and hands the running phase back to WAAPI', async () => {
		const { effects } = mockElementAnimations();
		view = createTestRoot();
		const frames = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
		const now = vi.spyOn(performance, 'now').mockReturnValue(0);
		await renderTravel({ sequence: travel });
		const body = view.container.querySelector('[data-travel]')!;
		const x = () => parseMatrix(body.getAttribute('transform'))![4];
		const clock = effects.get(body.parentElement!)!;
		clock.currentTime = 500;
		const next = { sequence: { ...travel }, playback: { speed: 2 }, transitionMs: 100 };
		await renderTravel(next);
		expect(x()).toBe(200);
		frames.mock.lastCall![0](50);
		expect(x()).toBe(120);
		await renderTravel({ ...next, playState: 'paused' });
		now.mockReturnValue(5000);
		await renderTravel(next);
		expect(x()).toBe(120);
		frames.mock.lastCall![0](5050);
		expect(effects.get(body)?.currentTime).toBe(200);
		expect(effects.get(body)?.playbackRate).toBe(2);

		now.mockReturnValue(10000);
		await renderTravel({ sequence: travel, transitionMs: 100 });
		frames.mock.lastCall![0](10050);
		expect(x()).toBe(50);
		await renderTravel({ ...next, transitionMs: 200 });
		expect(x()).toBe(50);
		frames.mock.lastCall![0](10150);
		expect(x()).toBe(65);
	});

	it.each(['auto', 'fallback'] as const)(
		'keeps an airborne shadow under the body until the blend lands (%s)',
		async (backend) => {
			mockElementAnimations();
			view = createTestRoot();
			vi.stubGlobal('__SUIFREN_ANIMATION_BACKEND__', backend);
			const frames = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
			vi.spyOn(performance, 'now').mockReturnValue(0);
			const midAir = {
				duration: 1000,
				shadow: 'airborne',
				tracks: [{ part: 'body', keyframes: [{ at: 0, pose: { translate: { x: 0, y: -50 } } }] }],
			} satisfies AnimationSequence;
			const renderShadow = (config: AnimationConfig) =>
				view.render(
					<svg>
						<AnimationProvider animation={config}>
							<AnimatedGroundShadow visible />
						</AnimationProvider>
					</svg>,
				);
			const scale = () =>
				view.container.querySelector('ellipse')!.parentElement!.getAttribute('transform');

			await renderShadow({ sequence: midAir });
			await renderShadow({ sequence: travel, transitionMs: 100 });
			expect(scale()).toBe('scale(0.5)');
			act(() => {
				frames.mock.lastCall![0](50);
			});
			expect(scale()).toBe('scale(0.75)');
			act(() => {
				frames.mock.lastCall![0](100);
			});
			expect(scale()).toBeNull();

			await renderShadow({ sequence: midAir, transitionMs: 0 });
			await renderShadow({ sequence: { ...travel }, transitionMs: 0 });
			expect(scale()).toBeNull();
		},
	);

	it.each([
		['forward', false, 100, 400],
		['forward', true, 300, 400],
		['reverse', true, 100, 0],
	] as const)(
		'retains excess frame time and completed passes (%s, alternate=%s)',
		async (direction, alternate, expected, final) => {
			view = createTestRoot();
			vi.stubGlobal('__SUIFREN_ANIMATION_BACKEND__', 'fallback');
			const frames = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
			vi.spyOn(performance, 'now').mockReturnValue(0);
			const playback = { iterations: 3, alternate };
			const config = { sequence: travel, direction, playback, holdOnComplete: true };
			await renderTravel(config);
			const body = view.container.querySelector('[data-travel]')!;
			const x = () => parseMatrix(body.getAttribute('transform'))![4];
			frames.mock.lastCall![0](1250);
			expect(x()).toBe(expected);
			await renderTravel({ ...config, playback: { ...playback, speed: 2 } });
			const calls = frames.mock.calls.length;
			frames.mock.lastCall![0](2150);
			expect(x()).toBe(final);
			expect(frames).toHaveBeenCalledTimes(calls);
		},
	);
	it('seeks to a paused end on a looping sequence, then plays when the override is released', async () => {
		const { effects } = mockElementAnimations();
		view = createTestRoot();
		const config = {
			sequence: travel,
			playback: { iterations: 'infinite' },
			transitionMs: 0,
		} satisfies AnimationConfig;
		await renderTravel(config);
		const body = view.container.querySelector('[data-travel]')!;
		effects.get(body.parentElement!)!.currentTime = 250;
		await renderTravel({ ...config, playState: 'paused', startAt: 'end' });
		expect(effects.get(body)?.currentTime).toBe(1000);
		expect(effects.get(body)?.pause).toHaveBeenCalledOnce();
		await renderTravel(config);
		expect(effects.get(body)?.currentTime).toBe(0);
	});

	it('changes reflection at the same instant for both a native arm and its sleeve', async () => {
		const { keyframes } = mockElementAnimations();
		view = createTestRoot();
		const armAnimation = {
			sequence: {
				duration: 230,
				tracks: [
					{
						part: 'rightArm',
						keyframes: [
							{ at: 0, pose: { rotate: 0 } },
							{ at: 73, pose: { rotate: -70, armRoll: true } },
							{ at: 181, pose: { rotate: -30 } },
						],
					},
				],
			},
		} satisfies AnimationConfig;
		await view.render(
			<svg>
				<AnimationProvider animation={armAnimation}>
					<AnimatedAccessory fallbackPart="rightArm">
						<g data-test-arm transform={PART_BASE_TRANSFORMS.rightArm} />
					</AnimatedAccessory>
					<AnimatedAccessory fallbackPart="rightArm">
						<g data-test-sleeve transform="matrix(1, 0, 0, 1, 1782.67, 2108.67)" />
					</AnimatedAccessory>
				</AnimationProvider>
			</svg>,
		);
		for (const [selector, normal, rolled] of [
			['[data-test-arm]', 'scale(-1, 1)', 'scale(1, 1)'],
			['[data-test-sleeve]', 'scale(1, 1)', 'scale(-1, 1)'],
		] as const) {
			const target = view.container.querySelector(selector);
			expect.assert(target != null);
			const frames = keyframes.get(target);
			expect.assert(frames != null);
			const orientations = (at: number) =>
				frames
					.filter((frame) => frame.offset === at / 230)
					.map((frame) => {
						const transform = String(frame['transform']);
						return transform.slice(transform.lastIndexOf('scale('));
					});
			expect(orientations(73)).toEqual([normal, rolled]);
			expect(orientations(181)).toEqual([rolled, normal]);
		}
	});

	const customTrophy = {
		type: 'object',
		category: 'test',
		name: 'trophy',
		collection: 'test',
		description: '',
		price: 0,
		quantity: null,
		renderOptions: {
			assetSrc: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E',
			animationPart: 'leftArm',
		},
	} satisfies AccessoryMetadata;
	const pencil = ACCESSORIES.find(({ name }) => name === 'pencil')!;

	it.each([
		['embedded custom SVG', EmbeddedSuiFrenImage, customTrophy, 'image'],
		['embedded catalogue artwork', EmbeddedSuiFrenImage, pencil, 'path'],
		['asset custom SVG', SuiFrenImage, customTrophy, 'image'],
		['asset catalogue symbol', SuiFrenImage, pencil, 'use'],
	] as const)('keeps %s oriented during a native hand roll', async (_, Image, object, markup) => {
		const { keyframes } = mockElementAnimations();
		const register = vi.spyOn(AnimationStore.prototype, 'registerElement');
		view = createTestRoot();
		await view.render(
			<Image
				attributes={{ ...colors, earShape: 'default' }}
				accessories={[object]}
				animation={{
					sequence: {
						duration: 230,
						tracks: [
							{
								part: 'leftArm',
								keyframes: [
									{ at: 0, pose: { rotate: 0 } },
									{ at: 230, pose: { rotate: 60, armRoll: true } },
								],
							},
						],
					},
				}}
			/>,
		);
		const store = register.mock.contexts[0];
		expect.assert(store instanceof AnimationStore);
		const leftArmTargets = store.getAnimationTargets().filter(({ part }) => part === 'leftArm');
		const held = leftArmTargets.find(({ isHandheld }) => isHandheld);
		const arm = leftArmTargets.find(({ isHandheld }) => !isHandheld);
		expect.assert(held != null);
		expect.assert(arm != null);
		expect(held.element.querySelector(markup)).not.toBeNull();
		const heldFrames = keyframes.get(held.element);
		expect.assert(heldFrames != null);
		expect(heldFrames.filter((frame) => frame.offset === 1)).toHaveLength(1);
		expect(heldFrames.at(-1)?.['transform']).toMatch(/scale\(1, 1\)$/u);
		expect(heldFrames.at(-1)?.['transform']).not.toBe(heldFrames[0]?.['transform']);
		expect(keyframes.get(arm.element)?.at(-1)?.['transform']).toMatch(/scale\(-1, 1\)$/u);
	});

	it.each([
		['capy', { ...colors, earShape: 'default' }],
		['bullshark', { ...colors, finStyle: 'classic' }],
	] satisfies Array<[string, SuiFrenAttributes]>)(
		'keeps live %s parts in phase across detail and microphone changes',
		async (_, attributes) => {
			const { effects } = mockElementAnimations();
			const register = vi.spyOn(AnimationStore.prototype, 'registerElement');
			view = createTestRoot();
			const microphone = ACCESSORIES.find((item) => item.name === 'microphone')!;
			const config = {
				...animation,
				sequence: {
					...animation.sequence,
					name: 'talkMicrophone',
					tracks: [
						...animation.sequence.tracks,
						{ ...animation.sequence.tracks[0]!, part: 'leftArm' },
					],
				},
			} satisfies AnimationConfig;
			const render = (detail: 'head' | 'full', accessories: Array<typeof microphone> = []) =>
				view.render(
					<SuiFrenImage
						attributes={attributes}
						detail={detail}
						accessories={accessories}
						animation={config}
					/>,
				);
			await render('head');
			const store = register.mock.contexts[0];
			expect.assert(store instanceof AnimationStore);
			const clock = effects.get(view.container.querySelector('svg > g')!)!;
			clock.currentTime = 350;
			const targets = (part: 'head' | 'body' | 'leftArm') =>
				store
					.getAnimationTargets()
					.filter((target) => target.part === part)
					.map((target) => target.element);
			expect(targets('head').length).toBeGreaterThan(0);
			expect(targets('body')).toHaveLength(0);
			await render('full');
			await vi.waitFor(() => {
				expect(targets('body').length).toBeGreaterThan(0);
			});
			const body = targets('body')[0]!;
			expect(effects.get(body)?.currentTime).toBe(350);
			const replaceArm = async (accessories: Array<typeof microphone>) => {
				const oldArms = targets('leftArm');
				expect(oldArms.length).toBeGreaterThan(0);
				await render('full', accessories);
				await vi.waitFor(() => {
					expect(targets('leftArm').some((arm) => arm.querySelector('path') != null)).toBe(true);
					for (const arm of oldArms) {
						expect(arm.isConnected).toBe(false);
						expect(targets('leftArm')).not.toContain(arm);
						expect(effects.get(arm)?.cancel).toHaveBeenCalledOnce();
					}
					for (const arm of targets('leftArm')) {
						expect(arm.isConnected).toBe(true);
						expect(effects.get(arm)?.currentTime).toBe(350);
					}
				});
			};
			await replaceArm([microphone]);
			await replaceArm([]);
			await render('head');
			await vi.waitFor(() => {
				expect(targets('body')).toHaveLength(0);
			});
			expect(targets('leftArm')).toHaveLength(0);
			expect(effects.get(body)?.cancel).toHaveBeenCalledOnce();
			expect(targets('head').length).toBeGreaterThan(0);
			expect(store.getAnimationTargets().every(({ element }) => element.isConnected)).toBe(true);
			expect(clock.cancel).not.toHaveBeenCalled();
		},
	);

	it('keeps the body in phase across replacement, paused equipment changes and removal', async () => {
		const { effects, animate } = mockElementAnimations();
		const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
		const register = vi.spyOn(AnimationStore.prototype, 'registerElement');
		view = createTestRoot();
		await view.render(<Outfit outfit="first" />);
		const body = view.container.querySelector('[data-body]')!;
		const limb = view.container.querySelector<SVGGElement>('[data-limb]')!;
		const clock = effects.get(body.parentElement!)!;
		const bodyEffect = effects.get(body)!;
		const first = effects.get(limb)!;
		const store = register.mock.contexts[0];
		expect.assert(store instanceof AnimationStore);
		expect(register).toHaveBeenCalledTimes(2);
		expect(store.getAnimationTargets()).toHaveLength(2);

		const duplicate = store.registerElement({ part: 'fin', element: limb });
		expect(effects.get(limb)).toBe(first);
		duplicate();
		expect(first.cancel).not.toHaveBeenCalled();

		clock.currentTime = bodyEffect.currentTime = 500;
		clock.startTime = bodyEffect.startTime = 100;
		await view.render(<Outfit outfit="second" />);
		const replacement = view.container.querySelector('[data-limb]')!;
		expect(replacement).not.toBe(limb);
		expect(first.cancel).toHaveBeenCalledOnce();
		expect(store.getAnimationTargets().map(({ element }) => element)).toEqual([body, replacement]);
		expect(effects.get(replacement)?.startTime).toBe(100);
		expect(effects.get(body)).toBe(bodyEffect);
		expect(bodyEffect.currentTime).toBe(500);
		expect(bodyEffect.cancel).not.toHaveBeenCalled();

		visibility.mockReturnValue('hidden');
		document.dispatchEvent(new Event('visibilitychange'));
		expect(bodyEffect.pause).toHaveBeenCalledOnce();
		await view.render(<Outfit />);
		expect(effects.get(replacement)?.cancel).toHaveBeenCalledOnce();
		await view.render(<Outfit outfit="third" />);
		const third = effects.get(view.container.querySelector('[data-limb]')!)!;
		expect(third.currentTime).toBe(500);
		expect(third.pause).toHaveBeenCalledOnce();
		visibility.mockReturnValue('visible');
		document.dispatchEvent(new Event('visibilitychange'));
		expect(third.play).toHaveBeenCalledOnce();
		expect(first.play).not.toHaveBeenCalled();

		await view.render(null);
		expect(third.cancel).toHaveBeenCalledOnce();
		expect(clock.cancel).toHaveBeenCalledOnce();
		expect(bodyEffect.cancel).toHaveBeenCalledOnce();
		expect(store.getAnimationTargets()).toHaveLength(0);
		const calls = animate.mock.calls.length;
		const release = store.registerElement({
			part: 'body',
			element: document.createElementNS('http://www.w3.org/2000/svg', 'g'),
		});
		expect(animate).toHaveBeenCalledTimes(calls);
		release();
	});
});

describe('shared animation targets', () => {
	it.each([
		[0, 1],
		[1, 0],
	] as const)('releases owners %i then %i with one removal', (first, last) => {
		const store = new AnimationStore();
		const changes: Array<'add' | 'remove'> = [];
		store.subscribeTargets((_target, change) => {
			changes.push(change);
		});
		const element = document.createElementNS('http://www.w3.org/2000/svg', 'g');
		const owners = [
			store.registerElement({ part: 'body', element }),
			store.registerElement({ part: 'body', element }),
		] as const;
		owners[first]();
		expect(store.getAnimationTargets()).toHaveLength(1);
		expect(changes).toEqual(['add']);
		owners[last]();
		expect(store.getAnimationTargets()).toHaveLength(0);
		expect(changes).toEqual(['add', 'remove']);
	});
});

describe('AnimationController transitions', () => {
	it('turns the arm over at the blend midpoint without interpolating the reflection', () => {
		const store = new AnimationStore();
		const controller = new AnimationController(store);
		const poses = vi.spyOn(store, 'setPoses');
		const rolled = () => poses.mock.lastCall?.[0].get('leftArm')?.armRoll;
		controller.applyConfig({ sequence: grip(false, 0) });
		controller.applyConfig({ sequence: grip(true, 60), transitionMs: 100 });
		controller.update(49);
		expect(rolled()).toBe(false);
		controller.update(1);
		expect(rolled()).toBe(true);
		controller.update(50);
		expect(rolled()).toBe(true);
	});
});

describe('AnimationController reset', () => {
	it.each([null, { preset: 'wave' as const }])(
		'clears active poses and settles playback for %j',
		(config) => {
			const store = new AnimationStore();
			const controller = new AnimationController(store);
			const element = document.createElementNS('http://www.w3.org/2000/svg', 'g');
			element.setAttribute('transform', bodyTransform);
			store.registerElement({ part: 'body', element });
			const base = element.getAttribute('transform');
			controller.applyConfig(animation);
			expect(controller.update(500)).toBe(true);
			expect(element.getAttribute('transform')).not.toBe(base);
			controller.applyConfig(config);
			expect(element.getAttribute('transform')).toBe(base);
			expect(controller.needsAnimationFrame()).toBe(false);
			const clear = vi.spyOn(store, 'clear');
			expect(controller.update(500)).toBe(false);
			expect(clear).not.toHaveBeenCalled();
		},
	);
});
