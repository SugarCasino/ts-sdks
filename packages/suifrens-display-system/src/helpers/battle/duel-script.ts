// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { type AnimationPresetName, getPresetDurationMs } from '../../animation/presets/index.js';
import type { PlaybackOptions } from '../../types/animation.type.js';
import type { DuelHealth, DuelSide, DuelState, DuelStep } from '../../types/battle.type.js';
import { wait } from '../../utils/wait.js';

export type PlayPresetOptions = {
	side: DuelSide;
	preset: AnimationPresetName;
	playback?: PlaybackOptions | undefined;
	holdOnComplete?: boolean | undefined;
};

export type DuelScriptActions<TExpression extends string> = {
	getState: () => DuelState<TExpression>;
	setPhase: (phase: string) => void;
	setExpression: (side: DuelSide, expression: TExpression) => void;
	playPreset: (options: PlayPresetOptions) => void;
	idle: (side: DuelSide) => void;
	applyDamage: (side: DuelSide, amount: number) => void;
	markDead: (side: DuelSide) => void;
};

type DuelScript<TExpression extends string> = {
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

export function asSideMap(
	value: number | DuelHealth | undefined,
	fallback: DuelHealth,
): DuelHealth {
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
}: DuelScript<TExpression>): Promise<void> {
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
				const { side, preset, playback, holdOnComplete } = step;
				if (isDead(side)) {
					break;
				}
				express(side, step.expression);
				playPreset({ side, preset, playback, holdOnComplete });
				if (step.durationMs == null) {
					break;
				}
				// oxlint-disable-next-line no-await-in-loop -- Keep the pose active for its scripted duration.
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
				const attackDuration = getPresetDurationMs(attacker.preset) ?? 0;
				const hitDelayMs =
					target.delayMs ??
					(MIDPOINT_CONTACT_PRESETS.has(attacker.preset)
						? attackDuration / 2
						: DEFAULT_HIT_REACTION_DELAY_MS);

				express(attacker.side, attacker.expression);
				express(targetSide, target.expression);
				playPreset({ side: attacker.side, preset: attacker.preset, playback: PLAY_ONCE });

				// oxlint-disable-next-line no-await-in-loop -- Apply damage only after the attack reaches its hit frame.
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

				const reactionDuration = getPresetDurationMs(hitPreset) ?? 0;
				// oxlint-disable-next-line no-await-in-loop -- Wait for attack and reaction animations before returning to idle.
				await pause(Math.max(attackDuration - hitDelayMs, reactionDuration));
				// oxlint-disable-next-line no-await-in-loop -- Preserve the pause between consecutive attacks.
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
				// oxlint-disable-next-line no-await-in-loop -- Complete the death animation before the next step.
				await pause(getPresetDurationMs(preset));
				// oxlint-disable-next-line no-await-in-loop -- Preserve the scripted pause after death.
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
				// oxlint-disable-next-line no-await-in-loop -- Complete the victory animation before the next step.
				await pause(getPresetDurationMs(preset, playback));
				// oxlint-disable-next-line no-await-in-loop -- Preserve the scripted pause after victory.
				await pause(step.afterMs);

				if (!isDead(side)) {
					returnToIdle(side);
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
}
