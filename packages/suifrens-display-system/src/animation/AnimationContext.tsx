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
import { observePlaybackVisibility } from '../helpers/animation/playback-visibility.js';
import type { AnimationConfig, AnimationShadow } from '../types/animation.type.js';
import { nowMs } from '../utils/now.js';
import { AnimationController } from './animation-controller.js';
import { AnimationStore } from './animation-store.js';
import { getCorePresetSequence } from './presets/core-lookup.js';
import { isDeferredPreset, loadDeferredPresetSequence } from './presets/resolver.js';
import { startWaapiAnimation } from './waapi-backend.js';

type AnimationContextValue = {
	shadow: AnimationShadow;
	store: AnimationStore;
};

type AnimationProviderProps = {
	animation?: AnimationConfig | null;
	children: ReactNode;
};

const AnimationContext = createContext<AnimationContextValue | null>(null);

function useResolvedAnimationConfig(animation: AnimationConfig | null): AnimationConfig | null {
	const presetName = animation && 'preset' in animation ? animation.preset : undefined;
	const immediateSequence =
		presetName != null && presetName !== '' ? getCorePresetSequence(presetName) : undefined;
	const [deferred, setDeferred] = useState<{
		preset: string;
		sequence: ReturnType<typeof getCorePresetSequence> | null;
	} | null>(null);

	useEffect(() => {
		if (
			presetName == null ||
			presetName === '' ||
			immediateSequence ||
			!isDeferredPreset(presetName)
		) {
			return;
		}

		let cancelled = false;

		loadDeferredPresetSequence(presetName)
			.then((sequence) => {
				if (!cancelled) {
					setDeferred({ preset: presetName, sequence });
				}
			})
			.catch(() => {
				if (!cancelled) {
					setDeferred({ preset: presetName, sequence: null });
				}
			});

		return () => {
			cancelled = true;
		};
	}, [immediateSequence, presetName]);

	return useMemo<AnimationConfig | null>(() => {
		if (!animation) {
			return null;
		}

		if ('sequence' in animation) {
			return animation;
		}

		const { preset, ...rest } = animation;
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

export function AnimationProvider({ animation = null, children }: AnimationProviderProps) {
	const resolvedAnimation = useResolvedAnimationConfig(animation);
	const store = useMemo(() => new AnimationStore(), []);
	const controller = useMemo(() => new AnimationController(store), [store]);
	const rootRef = useRef<SVGGElement | null>(null);

	useEffect(
		() => () => {
			controller.stop();
		},
		[controller],
	);

	useEffect(() => {
		const root = rootRef.current;
		const waapi = startWaapiAnimation(store, resolvedAnimation, root);
		if (waapi.handled) {
			controller.stop();
			const disconnect = observePlaybackVisibility(root, waapi.play, waapi.pause);
			return () => {
				disconnect();
				waapi.cleanup();
			};
		}

		controller.applyConfig(resolvedAnimation);
		if (!controller.needsAnimationFrame()) {
			return;
		}

		let raf: number | null = null;
		let last = nowMs();

		const tick = (time: number): void => {
			raf = null;
			const delta = time - last;
			last = time;
			if (controller.update(delta)) {
				raf = requestAnimationFrame(tick);
			}
		};

		const play = (): void => {
			if (raf == null && controller.needsAnimationFrame()) {
				last = nowMs();
				raf = requestAnimationFrame(tick);
			}
		};
		const pause = (): void => {
			if (raf != null) {
				cancelAnimationFrame(raf);
				raf = null;
			}
		};
		const disconnect = observePlaybackVisibility(root, play, pause);
		return () => {
			disconnect();
			pause();
		};
	}, [controller, resolvedAnimation, store]);

	const shadow = resolvedAnimation?.sequence?.shadow ?? 'static';
	const value = useMemo<AnimationContextValue>(() => ({ store, shadow }), [store, shadow]);

	return (
		<AnimationContext.Provider value={value}>
			<g ref={rootRef}>{children}</g>
		</AnimationContext.Provider>
	);
}

export function useAnimationStore(): AnimationStore | null {
	return useContext(AnimationContext)?.store ?? null;
}

export function useAnimationShadow(): AnimationShadow {
	return useContext(AnimationContext)?.shadow ?? 'static';
}
