// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
	asSideMap,
	DEFAULT_DUEL_MAX_HEALTH,
	type PlayPresetOptions,
	runDuelScript,
	type SetPhaseOptions,
} from '../helpers/battle/duel-script.js';
import type { AnimationConfig } from '../types/animation-config.type.js';
import type {
	DuelHealth,
	DuelSide,
	DuelState,
	UseDuelScriptOptions,
	UseDuelScriptResult,
} from '../types/battle.type.js';

export function useDuelScript<TExpression extends string = string>({
	script,
	baseExpression,
	maxHealth: maxHealthProp,
	initialHealth: initialHealthProp,
	idlePreset = 'idle',
	autoStart = true,
	disabled = false,
}: UseDuelScriptOptions<TExpression>): UseDuelScriptResult<TExpression> {
	const maxHealth = useMemo(
		() =>
			asSideMap({
				value: maxHealthProp,
				fallback: { left: DEFAULT_DUEL_MAX_HEALTH, right: DEFAULT_DUEL_MAX_HEALTH },
			}),
		[maxHealthProp],
	);
	const initialHealth = useMemo(
		() => asSideMap({ value: initialHealthProp, fallback: maxHealth }),
		[initialHealthProp, maxHealth],
	);

	const baseExpressions = useMemo(
		() => ({ left: baseExpression.left, right: baseExpression.right }),
		[baseExpression.left, baseExpression.right],
	);

	// Keep inline scripts with unchanged steps from restarting the duel on every render.
	const [steps, setSteps] = useState(script.steps);
	if (steps !== script.steps && JSON.stringify(steps) !== JSON.stringify(script.steps)) {
		setSteps(script.steps);
	}

	const triggerRef = useRef<DuelHealth>({ left: 0, right: 0 });
	const controllerRef = useRef<AbortController | null>(null);

	const initialState = useMemo<DuelState<TExpression>>(
		() => ({
			left: {
				health: initialHealth.left,
				maxHealth: maxHealth.left,
				expression: baseExpressions.left,
				baseExpression: baseExpressions.left,
				status: 'alive',
				animation: { preset: idlePreset, playback: { iterations: 'infinite' as const } },
			},
			right: {
				health: initialHealth.right,
				maxHealth: maxHealth.right,
				expression: baseExpressions.right,
				baseExpression: baseExpressions.right,
				status: 'alive',
				animation: { preset: idlePreset, playback: { iterations: 'infinite' as const } },
			},
			phase: 'ready',
			label: script.name,
			running: false,
		}),
		[
			baseExpressions.left,
			baseExpressions.right,
			idlePreset,
			initialHealth.left,
			initialHealth.right,
			maxHealth.left,
			maxHealth.right,
			script.name,
		],
	);

	const stateRef = useRef<DuelState<TExpression>>(initialState);
	const [state, setState] = useState<DuelState<TExpression>>(initialState);

	const commit = useCallback(
		(updater: (prev: DuelState<TExpression>) => DuelState<TExpression>) => {
			const next = updater(stateRef.current);
			stateRef.current = next;
			setState(next);
		},
		[],
	);

	const abortRun = useCallback(() => {
		controllerRef.current?.abort();
		controllerRef.current = null;
	}, []);

	const reset = useCallback(() => {
		abortRun();
		triggerRef.current = { left: 0, right: 0 };
		commit(() => initialState);
	}, [abortRun, commit, initialState]);

	const setPhase = useCallback(
		({ phase, label }: SetPhaseOptions) => {
			commit((prev) => ({ ...prev, phase, label }));
		},
		[commit],
	);

	const setExpression = useCallback(
		(side: DuelSide, expression: TExpression) => {
			commit((prev) => ({
				...prev,
				[side]: { ...prev[side], expression },
			}));
		},
		[commit],
	);

	const playPreset = useCallback(
		({ side, preset, playback, holdOnComplete }: PlayPresetOptions) => {
			triggerRef.current[side] += 1;
			const trigger = triggerRef.current[side];
			const config: AnimationConfig = {
				preset,
				...(playback && { playback }),
				trigger,
				...(holdOnComplete != null && { holdOnComplete }),
			};
			commit((prev) => ({
				...prev,
				[side]: { ...prev[side], animation: config },
			}));
		},
		[commit],
	);

	const idle = useCallback(
		(side: DuelSide) => {
			playPreset({ side, preset: idlePreset, playback: { iterations: 'infinite' } });
		},
		[idlePreset, playPreset],
	);

	const applyDamage = useCallback(
		(side: DuelSide, amount: number) => {
			commit((prev) => ({
				...prev,
				[side]: { ...prev[side], health: Math.max(0, prev[side].health - Math.max(0, amount)) },
			}));
		},
		[commit],
	);

	const markDead = useCallback(
		(side: DuelSide) => {
			commit((prev) => ({
				...prev,
				[side]: { ...prev[side], status: 'dead' },
			}));
		},
		[commit],
	);

	const start = useCallback(async () => {
		if (disabled || typeof window === 'undefined') {
			return;
		}

		reset();
		const controller = new AbortController();
		controllerRef.current = controller;
		const { signal } = controller;
		commit((prev) => ({ ...prev, running: true }));

		try {
			await runDuelScript({
				steps,
				actions: {
					getState: () => stateRef.current,
					setPhase,
					setExpression,
					playPreset,
					idle,
					applyDamage,
					markDead,
				},
				signal,
			});
		} catch (error) {
			if (!(error instanceof Error && error.name === 'AbortError')) {
				setPhase({ phase: 'error' });
				// Swallow errors to keep the hook safe in Storybook / long-lived UIs.
				// Consumers can introspect `phase` or fork the hook for stricter handling.
				console.error(error);
			}
		} finally {
			if (controllerRef.current === controller) {
				controllerRef.current = null;
				commit((prev) => ({ ...prev, running: false }));
			}
		}
	}, [
		applyDamage,
		commit,
		disabled,
		idle,
		markDead,
		playPreset,
		reset,
		steps,
		setExpression,
		setPhase,
	]);

	const restart = useCallback(() => {
		if (disabled) {
			reset();
		} else {
			void start();
		}
	}, [disabled, reset, start]);

	const stop = useCallback(() => {
		abortRun();
		commit((prev) => ({ ...prev, running: false }));
	}, [abortRun, commit]);

	useEffect(() => abortRun, [abortRun]);

	useEffect(() => {
		if (stateRef.current.running && (disabled || (!autoStart && controllerRef.current == null))) {
			stop();
		}
		if (disabled || !autoStart) {
			return;
		}
		void start();
		return abortRun;
	}, [abortRun, autoStart, disabled, start, stop]);

	return {
		state,
		restart,
		stop,
		reset,
	};
}
