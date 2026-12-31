// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from 'react';
import { ANIMATION_PART_ATTRIBUTE } from '../constants/data-attributes.js';
import {
	observePlaybackVisibility,
	reducedMotionQuery,
} from '../helpers/animation/playback-visibility.js';
import type { AnimationConfig } from '../types/animation-config.type.js';
import type { AnimationShadow } from '../types/animation.type.js';
import { nowMs } from '../utils/now.js';
import { AnimationController } from './animation-controller.js';
import { AnimationStore } from './animation-store.js';
import { getCorePresetSequence } from './presets/core-lookup.js';
import type { AnimationPresetName } from './presets/index.js';
import { isDeferredPreset, loadDeferredPresetSequence } from './presets/resolver.js';
import { startWaapiAnimation, type WaapiStartResult } from './waapi-backend.js';

type AnimationContextValue = {
	shadow: AnimationShadow;
	store: AnimationStore;
};

type AnimationProviderProps = {
	animation?: AnimationConfig | null;
	children: ReactNode;
};

const AnimationContext = createContext<AnimationContextValue | null>(null);

function useResolvedAnimationConfig(
	animation: AnimationConfig | null,
): AnimationConfig | null | undefined {
	const presetName = animation && 'preset' in animation ? animation.preset : undefined;
	const immediateSequence = presetName == null ? undefined : getCorePresetSequence(presetName);
	const [deferred, setDeferred] = useState<{
		preset: AnimationPresetName;
		sequence: ReturnType<typeof getCorePresetSequence> | null;
	} | null>(null);

	useEffect(() => {
		if (presetName == null || immediateSequence || !isDeferredPreset(presetName)) {
			return;
		}

		let cancelled = false;

		loadDeferredPresetSequence(presetName)
			.then((sequence) => {
				if (!cancelled) {
					setDeferred({ preset: presetName, sequence });
				}
			})
			.catch((error: unknown) => {
				if (!cancelled) {
					console.error(error);
					setDeferred({ preset: presetName, sequence: null });
				}
			});

		return () => {
			cancelled = true;
		};
	}, [immediateSequence, presetName]);

	return useMemo<AnimationConfig | null | undefined>(() => {
		if (!animation) {
			return null;
		}

		if ('sequence' in animation) {
			return animation;
		}

		const { preset, ...rest } = animation;
		if (
			!immediateSequence &&
			deferred?.preset !== preset &&
			isDeferredPreset(preset) &&
			rest.playState !== 'idle'
		) {
			return;
		}
		const resolvedSequence =
			immediateSequence ?? (deferred && deferred.preset === preset ? deferred.sequence : null);
		if (!resolvedSequence) {
			return null;
		}

		return {
			...rest,
			sequence: resolvedSequence,
		};
	}, [animation, deferred, immediateSequence]);
}

function resolvePausedEndpoint(config: AnimationConfig | null | undefined) {
	// Pin the opposite endpoint to one filled pass. An infinite loop would wrap to
	// the next pass at that exact instant and an unfilled one-shot would disappear.
	if (
		config?.playState === 'paused' &&
		config.startAt === (config.direction === 'reverse' ? 'start' : 'end')
	) {
		return { ...config, holdOnComplete: true, playback: { ...config.playback, iterations: 1 } };
	}
	return config;
}

function sequenceShadow(config: AnimationConfig | null | undefined): AnimationShadow {
	return config?.sequence?.shadow ?? 'static';
}

function createPlayback(store: AnimationStore, onSettle: (shadow: AnimationShadow) => void) {
	const controller = new AnimationController(store);
	let native: Extract<WaapiStartResult, { handled: true }> | null = null;
	let raf: number | null = null;
	let last: number | null = null;
	let currentConfig: AnimationConfig | null = null;
	let disconnect: (() => void) | undefined;

	function pause() {
		native?.pause();
		last = null;
		if (raf != null) {
			cancelAnimationFrame(raf);
			raf = null;
		}
	}

	function dispose() {
		disconnect?.();
		disconnect = undefined;
		pause();
		native?.cleanup();
		native = null;
		controller.stop();
	}

	function apply(root: SVGGElement | null, config: AnimationConfig | null | undefined) {
		const reused = config !== undefined && native?.update?.(config) === true;
		if (reused && disconnect && config?.playState !== 'paused') {
			return;
		}
		disconnect?.();
		disconnect = undefined;
		if (config === undefined) {
			// Freeze the visible pose while a deferred catalogue loads.
			pause();
			return;
		}

		currentConfig = config;
		function startNative() {
			const result = startWaapiAnimation({
				store,
				config: currentConfig,
				root,
				elapsed: controller.getElapsed(),
			});
			native = result.handled ? result : null;
		}

		if (raf == null) {
			last = null;
		}
		if (!reused) {
			if (native?.elapsed) {
				controller.sampleNativeTime(native.elapsed());
			}
			native?.cleanup();
			native = null;
			controller.applyConfig(config, reducedMotionQuery()?.matches !== true);
			if (!controller.isTransitioning()) {
				startNative();
				onSettle(sequenceShadow(config));
			}
		}

		// A parent can update speed on every frame before our callback runs.
		// Replacing a pending tick each time would prevent playback from advancing.
		if (raf != null && (native || !controller.needsAnimationFrame())) {
			cancelAnimationFrame(raf);
			raf = null;
		}

		function tick(time: number) {
			raf = null;
			const delta = time - (last ?? time);
			last = time;
			const blending = controller.isTransitioning();
			const running = controller.update(delta);
			const settled = blending && !controller.isTransitioning();
			if (settled) {
				onSettle(sequenceShadow(currentConfig));
			}
			if (!running) {
				return;
			}
			// Blend only once, then let the compositor continue at the same phase.
			if (settled) {
				startNative();
			}
			if (!native) {
				raf = requestAnimationFrame(tick);
			}
		}

		function play() {
			if (native) {
				native.play();
			} else if (raf == null && controller.needsAnimationFrame()) {
				last ??= nowMs();
				raf = requestAnimationFrame(tick);
			}
		}

		if (config?.playState === 'paused') {
			pause();
		} else if (
			config &&
			config.playState !== 'idle' &&
			(native || controller.needsAnimationFrame())
		) {
			disconnect = observePlaybackVisibility({ root, play, pause });
		}
	}

	return { apply, dispose };
}

export function AnimationProvider({ animation = null, children }: AnimationProviderProps) {
	const resolvedAnimation = useResolvedAnimationConfig(animation);
	const store = useMemo(() => new AnimationStore(), []);
	const nextShadow = sequenceShadow(resolvedAnimation);
	const [settledShadow, setSettledShadow] = useState(nextShadow);
	const playback = useMemo(() => createPlayback(store, setSettledShadow), [store]);
	const rootRef = useRef<SVGGElement | null>(null);
	useEffect(() => playback.dispose, [playback]);

	useEffect(() => {
		playback.apply(rootRef.current, resolvePausedEndpoint(resolvedAnimation));
	}, [playback, resolvedAnimation]);

	// Keep the outgoing shadow until the pose finishes blending. Every shadow matches the
	// static one at rest. An airborne shadow must mount before native playback starts.
	const shadow =
		nextShadow === 'airborne' || settledShadow === 'static' ? nextShadow : settledShadow;
	const value = useMemo<AnimationContextValue>(() => ({ store, shadow }), [store, shadow]);

	return (
		<AnimationContext.Provider value={value}>
			<g ref={rootRef}>{children}</g>
		</AnimationContext.Provider>
	);
}

// The parent moves this artwork as a unit. Keep its inner limb markers out of
// the parent's DOM scan and prevent them from registering a second time.
export function AttachedArtwork({
	transform,
	children,
}: {
	transform: string;
	children: ReactNode;
}) {
	const boundary = { [ANIMATION_PART_ATTRIBUTE]: '' };
	return (
		<AnimationContext.Provider value={null}>
			<g {...boundary} transform={transform}>
				{children}
			</g>
		</AnimationContext.Provider>
	);
}

export function useAnimationStore(): AnimationStore | null {
	return useContext(AnimationContext)?.store ?? null;
}

export function useAnimationShadow(): AnimationShadow {
	return useContext(AnimationContext)?.shadow ?? 'static';
}
