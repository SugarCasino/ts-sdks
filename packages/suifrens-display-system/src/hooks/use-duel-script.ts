// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getPresetDurationMs } from '../animation/presets/index.js';
import type { AnimationConfig, PlaybackOptions } from '../types/animation.type.js';
import type {
	DuelHealth,
	DuelSide,
	DuelState,
	UseDuelScriptOptions,
	UseDuelScriptResult,
} from '../types/battle.type.js';

const DEFAULT_DUEL_MAX_HEALTH = 20;
const DEFAULT_HIT_REACTION_DELAY_MS = 140;
const DEFAULT_POST_ATTACK_PAUSE_MS = 140;
const DEFAULT_VICTORY_ITERATIONS = 5;

function wait(ms: number, signal: AbortSignal): Promise<void> {
	return new Promise<void>((resolve, reject) => {
		if (signal.aborted) {
			reject(new DOMException('Aborted', 'AbortError'));
			return;
		}

		const onAbort = (): void => {
			window.clearTimeout(timeoutId);
			reject(new DOMException('Aborted', 'AbortError'));
		};

		const timeoutId = window.setTimeout(() => {
			signal.removeEventListener('abort', onAbort);
			resolve();
		}, ms);

		signal.addEventListener('abort', onAbort, { once: true });
	});
}

function asSideMap(value: number | DuelHealth | undefined, fallback: DuelHealth): DuelHealth {
	if (typeof value === 'number') {
		return { left: value, right: value };
	}
	return value ?? fallback;
}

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
			asSideMap(maxHealthProp, { left: DEFAULT_DUEL_MAX_HEALTH, right: DEFAULT_DUEL_MAX_HEALTH }),
		[maxHealthProp],
	);
	const initialHealth = useMemo(
		() => asSideMap(initialHealthProp, maxHealth),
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
			phase: script.name,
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
		(phase: string) => {
			commit((prev) => ({ ...prev, phase }));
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
		(side: DuelSide, preset: string, playback?: PlaybackOptions, holdOnComplete?: boolean) => {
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
			playPreset(side, idlePreset, { iterations: 'infinite' as const });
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
			for (const step of steps) {
				if (signal.aborted) {
					break;
				}

				const label =
					step.type === 'wait'
						? (step.label ?? 'Wait')
						: 'label' in step && step.label
							? step.label
							: step.type;

				setPhase(label);

				switch (step.type) {
					case 'wait': {
						// oxlint-disable-next-line no-await-in-loop -- Run script steps in order.
						await wait(step.ms, signal);
						break;
					}
					case 'pose': {
						if (stateRef.current[step.side].status === 'dead') {
							break;
						}
						if (step.expression != null && step.expression !== '') {
							setExpression(step.side, step.expression);
						}
						playPreset(step.side, step.preset, step.playback, step.holdOnComplete);
						if (step.durationMs == null) {
							break;
						}
						// oxlint-disable-next-line no-await-in-loop -- Keep the pose active for its scripted duration.
						await wait(step.durationMs, signal);
						if (step.revertToIdle !== false && stateRef.current[step.side].status !== 'dead') {
							idle(step.side);
							setExpression(step.side, stateRef.current[step.side].baseExpression);
						}
						break;
					}
					case 'attack': {
						const { attacker, target } = step;
						const targetSide = attacker.side === 'left' ? 'right' : 'left';
						if (stateRef.current[attacker.side].status === 'dead') {
							break;
						}
						const hitPreset = target.preset ?? 'hit';
						const hitDelayMs = target.delayMs ?? DEFAULT_HIT_REACTION_DELAY_MS;
						const afterMs = step.afterMs ?? DEFAULT_POST_ATTACK_PAUSE_MS;

						if (attacker.expression != null && attacker.expression !== '') {
							setExpression(attacker.side, attacker.expression);
						}
						if (target.expression != null && target.expression !== '') {
							setExpression(targetSide, target.expression);
						}

						playPreset(attacker.side, attacker.preset, { iterations: 1 as const });

						// oxlint-disable-next-line no-await-in-loop -- Apply damage only after the attack reaches its hit frame.
						await wait(hitDelayMs, signal);

						if (stateRef.current[targetSide].status !== 'dead') {
							playPreset(targetSide, hitPreset, { iterations: 1 as const });
							applyDamage(targetSide, target.damage);
						}

						const attackDuration =
							getPresetDurationMs(attacker.preset, { iterations: 1 as const }) ?? 0;
						const reactionDuration =
							getPresetDurationMs(hitPreset, { iterations: 1 as const }) ?? 0;
						const totalDuration = Math.max(attackDuration, hitDelayMs + reactionDuration);
						const remaining = Math.max(0, totalDuration - hitDelayMs);
						if (remaining > 0) {
							// oxlint-disable-next-line no-await-in-loop -- Wait for attack and reaction animations before returning to idle.
							await wait(remaining, signal);
						}
						// oxlint-disable-next-line no-await-in-loop -- Preserve the pause between consecutive attacks.
						await wait(afterMs, signal);

						if (stateRef.current[attacker.side].status !== 'dead') {
							idle(attacker.side);
							setExpression(attacker.side, stateRef.current[attacker.side].baseExpression);
						}

						if (
							stateRef.current[targetSide].status !== 'dead' &&
							stateRef.current[targetSide].health > 0
						) {
							idle(targetSide);
							setExpression(targetSide, stateRef.current[targetSide].baseExpression);
						}
						break;
					}
					case 'death': {
						if (stateRef.current[step.side].status === 'dead') {
							break;
						}
						if (step.expression != null && step.expression !== '') {
							setExpression(step.side, step.expression);
						}
						playPreset(step.side, step.preset, { iterations: 1 as const }, true);
						markDead(step.side);
						const duration = getPresetDurationMs(step.preset, { iterations: 1 as const });
						if (duration != null && duration !== 0 && !Number.isNaN(duration)) {
							// oxlint-disable-next-line no-await-in-loop -- Complete the death animation before the next step.
							await wait(duration, signal);
						}
						if (step.afterMs != null && step.afterMs !== 0 && !Number.isNaN(step.afterMs)) {
							// oxlint-disable-next-line no-await-in-loop -- Preserve the scripted pause after death.
							await wait(step.afterMs, signal);
						}
						break;
					}
					case 'victory': {
						if (stateRef.current[step.side].status === 'dead') {
							break;
						}

						const preset = step.preset ?? 'victory';
						const playback = { iterations: step.iterations ?? DEFAULT_VICTORY_ITERATIONS };
						if (step.expression != null && step.expression !== '') {
							setExpression(step.side, step.expression);
						}

						playPreset(step.side, preset, playback);
						const duration = getPresetDurationMs(preset, playback);
						if (duration != null && duration !== 0 && !Number.isNaN(duration)) {
							// oxlint-disable-next-line no-await-in-loop -- Complete the victory animation before the next step.
							await wait(duration, signal);
						}
						if (step.afterMs != null && step.afterMs !== 0 && !Number.isNaN(step.afterMs)) {
							// oxlint-disable-next-line no-await-in-loop -- Preserve the scripted pause after victory.
							await wait(step.afterMs, signal);
						}

						if (stateRef.current[step.side].status !== 'dead') {
							idle(step.side);
							setExpression(step.side, stateRef.current[step.side].baseExpression);
						}
						break;
					}
					default: {
						throw new Error(`Unknown duel step: ${JSON.stringify(step satisfies never)}`);
					}
				}
			}

			if (!signal.aborted) {
				setPhase('Complete');
			}
		} catch (error) {
			if (!(error instanceof Error && error.name === 'AbortError')) {
				setPhase('Error');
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
