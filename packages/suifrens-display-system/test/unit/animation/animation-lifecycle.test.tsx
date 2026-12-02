// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCESSORIES } from '../../../src/accessories/index.js';
import { AnimatedAccessory } from '../../../src/animation/AnimatedAccessory.js';
import { AnimationController } from '../../../src/animation/animation-controller.js';
import { AnimationStore } from '../../../src/animation/animation-store.js';
import { AnimationProvider } from '../../../src/animation/AnimationContext.js';
import { ANIMATION_PART_ATTRIBUTE } from '../../../src/constants/animation-attributes.js';
import { SuiFrenImage } from '../../../src/index.js';
import type { AnimationConfig } from '../../../src/types/animation.type.js';
import type { SuiFrenAttributes } from '../../../src/types/suifren.type.js';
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
	const animate = vi.fn<(this: Element) => ReturnType<typeof fakeAnimation>>(function (
		this: Element,
	) {
		const effect = fakeAnimation();
		effects.set(this, effect);
		return effect;
	});
	Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
	return { effects, animate };
}

describe('accessory playback lifecycle', () => {
	let view: ReturnType<typeof createTestRoot>;
	const originalAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
	afterEach(async () => {
		await view.unmount();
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
					.map((target) => target.element!);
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
			expect(
				store.getAnimationTargets().every(({ element }) => element?.isConnected === true),
			).toBe(true);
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

		const duplicate = store.registerElement('fin', limb);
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
		const release = store.registerElement(
			'body',
			document.createElementNS('http://www.w3.org/2000/svg', 'g'),
		);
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
			store.registerElement('body', element),
			store.registerElement('body', element),
		] as const;
		owners[first]();
		expect(store.getAnimationTargets()).toHaveLength(1);
		expect(changes).toEqual(['add']);
		owners[last]();
		expect(store.getAnimationTargets()).toHaveLength(0);
		expect(changes).toEqual(['add', 'remove']);
	});
});

describe('AnimationController reset', () => {
	it.each([null, { preset: 'unresolved' }])(
		'clears active poses and settles playback for %j',
		(config) => {
			const store = new AnimationStore();
			const controller = new AnimationController(store);
			const element = document.createElementNS('http://www.w3.org/2000/svg', 'g');
			element.setAttribute('transform', bodyTransform);
			store.registerElement('body', element);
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
