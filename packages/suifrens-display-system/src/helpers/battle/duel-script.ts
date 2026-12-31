// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { type AnimationPresetName, getPresetDurationMs } from '../../animation/presets/index.js';
import type { PlaybackOptions } from '../../types/animation.type.js';
import type {
	DuelHealth,
	DuelPhase,
	DuelSide,
	DuelState,
	DuelStep,
} from '../../types/battle.type.js';
import { wait } from '../../utils/wait.js';

export type PlayPresetOptions = {
	side: DuelSide;
	preset: AnimationPresetName;
	playback?: PlaybackOptions | undefined;
	holdOnComplete?: boolean | undefined;
};

export type SetPhaseOptions = {
	phase: DuelPhase;
	label?: string | undefined;
};

export type DuelScriptActions<TExpression extends string> = {
	getState: () => DuelState<TExpression>;
	setPhase: (options: SetPhaseOptions) => void;
	setExpression: (side: DuelSide, expression: TExpression) => void;
	playPreset: (options: PlayPresetOptions) => void;
	idle: (side: DuelSide) => void;
	applyDamage: (side: DuelSide, amount: number) => void;
	markDead: (side: DuelSide) => void;
};

type DuelScriptRun<TExpression extends string> = {
	steps: ReadonlyArray<DuelStep<TExpression>>;
	actions: DuelScriptActions<TExpression>;
	signal: AbortSignal;
};

const DEFAULT_HIT_REACTION_DELAY_MS = 140;
const DEFAULT_POST_ATTACK_PAUSE_MS = 140;
const DEFAULT_VICTORY_ITERATIONS = 5;
const PLAY_ONCE: PlaybackOptions = { iterations: 1 };
// These strikes make contact halfway through their authored pass.
const MIDPOINT_CONTACT_PRESETS = new Set<AnimationPresetName>(['punch', 'kick', 'melee']);
export const DEFAULT_DUEL_MAX_HEALTH = 20;

export function asSideMap({
	value,
	fallback,
}: {
	value: number | DuelHealth | undefined;
	fallback: DuelHealth;
}): DuelHealth {
	if (typeof value === 'number') {
		return { left: value, right: value };
	}
	return value ?? fallback;
}

/** Plays duel steps in order. Rejects with an `AbortError` when `signal` aborts during a wait. */
export async function runDuelScript<TExpression extends string>({
	steps,
	actions: { getState, setPhase, setExpression, playPreset, idle, applyDamage, markDead },
	signal,
}: DuelScriptRun<TExpression>): Promise<void> {
	const isDead = (side: DuelSide) => getState()[side].status === 'dead';

	const express = (side: DuelSide, expression: TExpression | undefined) => {
		if (expression != null && expression !== '') {
			setExpression(side, expression);
		}
	};

	const returnToIdle = (side: DuelSide) => {
		idle(side);
		setExpression(side, getState()[side].baseExpression);
	};

	const pause = async (ms: number | null | undefined) => {
		if (ms != null && ms > 0) {
			await wait(ms, signal);
		}
	};

	const playStep = async (step: DuelStep<TExpression>) => {
		switch (step.type) {
			case 'wait': {
				await wait(step.ms, signal);
				break;
			}
			case 'pose': {
				const { side, preset, playback, holdOnComplete } = step;
				if (isDead(side)) {
					break;
				}
				express(side, step.expression);
				playPreset({ side, preset, playback, holdOnComplete });
				if (step.durationMs == null) {
					break;
				}
				await wait(step.durationMs, signal);
				if (step.revertToIdle !== false && !isDead(side)) {
					returnToIdle(side);
				}
				break;
			}
			case 'attack': {
				const { attacker, target } = step;
				const targetSide = attacker.side === 'left' ? 'right' : 'left';
				if (isDead(attacker.side)) {
					break;
				}
				const hitPreset = target.preset ?? 'hit';
				const attackDuration = getPresetDurationMs({ preset: attacker.preset }) ?? 0;
				const hitDelayMs =
					target.delayMs ??
					(MIDPOINT_CONTACT_PRESETS.has(attacker.preset)
						? attackDuration / 2
						: DEFAULT_HIT_REACTION_DELAY_MS);

				express(attacker.side, attacker.expression);
				express(targetSide, target.expression);
				playPreset({ side: attacker.side, preset: attacker.preset, playback: PLAY_ONCE });

				await wait(hitDelayMs, signal);

				if (!isDead(targetSide)) {
					playPreset({
						side: targetSide,
						preset: hitPreset,
						playback: PLAY_ONCE,
						holdOnComplete: hitPreset === 'knockdown',
					});
					applyDamage(targetSide, target.damage);
				}

				const reactionDuration = getPresetDurationMs({ preset: hitPreset }) ?? 0;
				await pause(Math.max(attackDuration - hitDelayMs, reactionDuration));
				await wait(step.afterMs ?? DEFAULT_POST_ATTACK_PAUSE_MS, signal);

				if (!isDead(attacker.side)) {
					returnToIdle(attacker.side);
				}
				if (!isDead(targetSide) && getState()[targetSide].health > 0) {
					returnToIdle(targetSide);
				}
				break;
			}
			case 'death': {
				const { side, preset } = step;
				if (isDead(side)) {
					break;
				}
				express(side, step.expression);
				playPreset({ side, preset, playback: PLAY_ONCE, holdOnComplete: true });
				markDead(side);
				await pause(getPresetDurationMs({ preset }));
				await pause(step.afterMs);
				break;
			}
			case 'victory': {
				const { side, preset = 'victory' } = step;
				if (isDead(side)) {
					break;
				}
				const playback = { iterations: step.iterations ?? DEFAULT_VICTORY_ITERATIONS };
				express(side, step.expression);
				playPreset({ side, preset, playback });
				await pause(getPresetDurationMs({ preset, playback }));
				await pause(step.afterMs);

				if (!isDead(side)) {
					returnToIdle(side);
				}
				break;
			}
			default: {
				throw new RangeError(`Unknown duel step: ${JSON.stringify(step satisfies never)}`);
			}
		}
	};

	for (const step of steps) {
		if (signal.aborted) {
			break;
		}

		setPhase({ phase: step.type, label: step.label });

		// oxlint-disable-next-line no-await-in-loop -- Play the script steps in order.
		await playStep(step);
	}

	if (!signal.aborted) {
		setPhase({ phase: 'complete' });
	}
}
