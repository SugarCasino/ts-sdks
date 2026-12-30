// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { act, StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnimatedAccessory } from '../../../src/animation/AnimatedAccessory.js';
import { AnimationController } from '../../../src/animation/animation-controller.js';
import { AnimationProvider } from '../../../src/animation/AnimationContext.js';
import { getCorePresetSequence } from '../../../src/animation/presets/core-lookup.js';
import * as deferredPresets from '../../../src/animation/presets/resolver.js';
import * as waapi from '../../../src/animation/waapi-backend.js';
import type { AnimationConfig } from '../../../src/types/animation-config.type.js';
import type { AnimationSequence } from '../../../src/types/animation.type.js';
import { parseMatrix } from '../../../src/utils/matrix.js';
import { createTestRoot } from '../../helpers/react-dom.js';

const load = vi.fn<(name: string) => Promise<AnimationSequence | null>>();
let view: ReturnType<typeof createTestRoot>;

beforeEach(() => {
	view = createTestRoot();
	load.mockReset();
	vi.spyOn(deferredPresets, 'loadDeferredPresetSequence').mockImplementation(load);
	vi.spyOn(waapi, 'startWaapiAnimation').mockReturnValue({ handled: false });
});

afterEach(async () => {
	await view.unmount();
	vi.unstubAllGlobals();
});

function pendingSequence() {
	let resolve!: (sequence: AnimationSequence | null) => void;
	let reject!: (reason: Error) => void;
	const promise = new Promise<AnimationSequence | null>((done, fail) => {
		resolve = done;
		reject = fail;
	});
	return { promise, resolve, reject };
}

function renderBody(animation: AnimationConfig) {
	return view.render(
		<StrictMode>
			<svg>
				<AnimationProvider animation={animation}>
					<AnimatedAccessory fallbackPart="body">
						<g data-body />
					</AnimatedAccessory>
				</AnimationProvider>
			</svg>
		</StrictMode>,
	);
}

function bodyX() {
	const transform = view.container.querySelector('[data-body]')!.getAttribute('transform')!;
	return parseMatrix(transform)![4];
}

const stillBody = (x: number): AnimationSequence => ({
	duration: 1000,
	tracks: [{ part: 'body', keyframes: [{ at: 0, pose: { translate: { x, y: 0 } } }] }],
});

describe('Animation context', () => {
	it.each([
		[false, 0],
		[true, 40],
	] as const)(
		'settles a zero-duration sequence once in Strict Mode without requesting frames (hold=%s)',
		async (holdOnComplete, expectedX) => {
			const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0);
			await renderBody({
				sequence: {
					duration: 0,
					tracks: [{ part: 'body', keyframes: [{ at: 0, pose: { translate: { x: 10, y: 0 } } }] }],
				},
				holdOnComplete,
			});
			expect(bodyX()).toBe(expectedX);
			expect(frame).not.toHaveBeenCalled();
		},
	);

	it('preserves fallback time through pause, resume and speed changes until an explicit restart', async () => {
		const sequence: AnimationSequence = {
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
		const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
		const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
		const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
		const config = { sequence, transitionMs: 0, holdOnComplete: true };
		await renderBody(config);
		frame.mock.lastCall![0](250);
		expect(bodyX()).toBe(100);
		await renderBody({ ...config, playState: 'paused' });
		expect(bodyX()).toBe(100);
		expect(cancel).toHaveBeenCalledWith(1);
		clock.mockReturnValue(5000);
		await renderBody(config);
		expect(bodyX()).toBe(100);
		frame.mock.lastCall![0](5100);
		expect(bodyX()).toBe(140);
		clock.mockReturnValue(5100);
		const pendingFrames = frame.mock.calls.length;
		await renderBody({ ...config, playback: { speed: 1.5 } });
		await renderBody({ ...config, playback: { speed: 2 } });
		expect(frame).toHaveBeenCalledTimes(pendingFrames);
		expect(bodyX()).toBe(140);
		frame.mock.lastCall![0](5200);
		expect(bodyX()).toBe(220);
		clock.mockReturnValue(5200);
		await renderBody({ ...config, trigger: 'restart' });
		expect(bodyX()).toBe(0);
		const requests = frame.mock.calls.length;
		frame.mock.lastCall![0](6200);
		expect(bodyX()).toBe(400);
		expect(frame).toHaveBeenCalledTimes(requests);
	});

	it('keeps the previous pose while loading, then applies the new pose directly under reduced motion', async () => {
		const pending = pendingSequence();
		load.mockReturnValue(pending.promise);
		const media = window.matchMedia('(prefers-reduced-motion: reduce)');
		vi.spyOn(window, 'matchMedia').mockReturnValue(media);
		vi.spyOn(media, 'matches', 'get').mockReturnValue(true);
		const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0);
		await renderBody({ sequence: stillBody(10) });
		expect(bodyX()).toBe(40);
		await renderBody({ preset: 'hit' });
		expect(bodyX()).toBe(40);
		await act(async () => {
			pending.resolve(stillBody(15));
			await pending.promise;
		});
		expect(bodyX()).toBe(60);
		expect(frame).not.toHaveBeenCalled();
	});

	it('switching deferred presets never plays the previous sequence and ignores obsolete loads', async () => {
		const applied = vi.spyOn(AnimationController.prototype, 'applyConfig');
		const run = pendingSequence();
		const hit = pendingSequence();
		const death = pendingSequence();
		load
			.mockReturnValueOnce(run.promise)
			.mockReturnValueOnce(hit.promise)
			.mockReturnValueOnce(death.promise);
		const runSequence = { name: 'run', duration: 100, tracks: [] };
		const hitSequence = { name: 'hit', duration: 100, tracks: [] };
		const deathSequence = { name: 'death', duration: 100, tracks: [] };
		await view.render(
			<svg>
				<AnimationProvider animation={{ preset: 'run', playState: 'idle' }}>
					{null}
				</AnimationProvider>
			</svg>,
		);
		expect(applied.mock.lastCall?.[0]).toBeNull();
		await act(async () => {
			run.resolve(runSequence);

			await Promise.resolve();
		});
		expect(applied.mock.lastCall?.[0]).toMatchObject({ sequence: runSequence, playState: 'idle' });
		await view.render(
			<svg>
				<AnimationProvider animation={{ preset: 'hit', playState: 'idle' }}>
					{null}
				</AnimationProvider>
			</svg>,
		);
		expect(applied.mock.lastCall?.[0]).toBeNull();
		await view.render(
			<svg>
				<AnimationProvider animation={{ preset: 'death', playState: 'idle' }}>
					{null}
				</AnimationProvider>
			</svg>,
		);
		await act(async () => {
			hit.resolve(hitSequence);

			await Promise.resolve();
		});
		expect(applied.mock.lastCall?.[0]).toBeNull();
		await act(async () => {
			death.resolve(deathSequence);

			await Promise.resolve();
		});
		expect(applied.mock.lastCall?.[0]).toMatchObject({ sequence: deathSequence });
		await view.render(
			<svg>
				<AnimationProvider animation={null}>{null}</AnimationProvider>
			</svg>,
		);
		expect(applied.mock.lastCall?.[0]).toBeNull();
		await view.render(
			<svg>
				{/* @ts-expect-error -- Untyped callers can still pass an unknown name. */}
				<AnimationProvider animation={{ preset: 'unknown' }}>{null}</AnimationProvider>
			</svg>,
		);
		expect(applied.mock.lastCall?.[0]).toBeNull();
	});

	it('explicit and synchronous sequences remain immediate; rejected loads cannot replace them', async () => {
		const applied = vi.spyOn(AnimationController.prototype, 'applyConfig');
		const pending = pendingSequence();
		load.mockReturnValue(pending.promise);
		await view.render(
			<svg>
				<AnimationProvider animation={{ preset: 'run', playState: 'idle' }}>
					{null}
				</AnimationProvider>
			</svg>,
		);
		await view.render(
			<svg>
				<AnimationProvider animation={{ preset: 'walk', playState: 'idle' }}>
					{null}
				</AnimationProvider>
			</svg>,
		);
		expect(applied.mock.lastCall?.[0]).toMatchObject({ sequence: getCorePresetSequence('walk') });
		await act(async () => {
			pending.reject(new Error('load failed'));

			await Promise.resolve();
		});
		expect(applied.mock.lastCall?.[0]).toMatchObject({ sequence: getCorePresetSequence('walk') });
		const sequence = { name: 'custom', duration: 200, tracks: [] };
		await view.render(
			<svg>
				<AnimationProvider animation={{ sequence, playState: 'idle' }}>{null}</AnimationProvider>
			</svg>,
		);
		expect(applied.mock.lastCall?.[0]).toMatchObject({ sequence });
	});

	it('a failed current deferred load leaves animation disabled', async () => {
		const applied = vi.spyOn(AnimationController.prototype, 'applyConfig');
		const pending = pendingSequence();
		load.mockReturnValue(pending.promise);
		await view.render(
			<svg>
				<AnimationProvider animation={{ preset: 'run', playState: 'idle' }}>
					{null}
				</AnimationProvider>
			</svg>,
		);
		await act(async () => {
			pending.reject(new Error('load failed'));

			await Promise.resolve();
		});
		expect(applied.mock.lastCall?.[0]).toBeNull();
	});

	it.each([
		['waapi', []],
		['javascript', [[16]]],
	] as const)(
		'%s respects visibility from mount through resume',
		async (engine, expectedUpdates) => {
			const disconnect = vi.fn<() => void>();
			let intersect!: (entries: Array<{ isIntersecting: boolean }>) => void;
			vi.stubGlobal(
				'IntersectionObserver',
				class {
					constructor(callback: typeof intersect) {
						intersect = callback;
					}
					observe() {}
					disconnect = disconnect;
				},
			);
			vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(
				new DOMRect(0, window.innerHeight + 200, 10, 10),
			);
			const media = window.matchMedia('(prefers-reduced-motion: reduce)');
			vi.spyOn(window, 'matchMedia').mockReturnValue(media);
			const reduced = vi.spyOn(media, 'matches', 'get').mockReturnValue(false);
			const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
			const play = vi.fn<() => void>();
			const pause = vi.fn<() => void>();
			const cleanup = vi.fn<() => void>();
			const backends = {
				waapi: { handled: true, play, pause, cleanup },
				javascript: { handled: false },
			} as const;
			vi.mocked(waapi.startWaapiAnimation).mockReturnValueOnce(backends[engine]);
			const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0);
			const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
			vi.spyOn(AnimationController.prototype, 'needsAnimationFrame').mockReturnValue(true);
			const update = vi.spyOn(AnimationController.prototype, 'update').mockReturnValue(false);
			const clock = vi.spyOn(performance, 'now').mockReturnValue(100);
			await view.render(
				<svg>
					<AnimationProvider animation={{ preset: 'walk' }}>{null}</AnimationProvider>
				</svg>,
			);
			const start = { waapi: play, javascript: frame }[engine];
			expect(start).not.toHaveBeenCalled();
			visibility.mockReturnValue('hidden');
			intersect([{ isIntersecting: true }]);
			expect(start).not.toHaveBeenCalled();
			visibility.mockReturnValue('visible');
			document.dispatchEvent(new Event('visibilitychange'));
			expect(start).toHaveBeenCalledTimes(1);
			reduced.mockReturnValue(true);
			media.dispatchEvent(new Event('change'));
			const stalled = { waapi: pause, javascript: cancel }[engine];
			expect(stalled).toHaveBeenCalled();
			clock.mockReturnValue(10000);
			reduced.mockReturnValue(false);
			media.dispatchEvent(new Event('change'));
			expect(start).toHaveBeenCalledTimes(2);
			frame.mock.lastCall?.[0](10016);
			expect(update.mock.calls).toEqual(expectedUpdates);
			await view.render(null);
			expect(disconnect).toHaveBeenCalledOnce();
			document.dispatchEvent(new Event('visibilitychange'));
			media.dispatchEvent(new Event('change'));
			expect(start).toHaveBeenCalledTimes(2);
		},
	);
});
