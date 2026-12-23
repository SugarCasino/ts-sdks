// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { getPresetDurationMs } from '../../animation/presets/index.js';
import type { PlaybackOptions } from '../../types/animation.type.js';
import type { DuelHealth, DuelSide, DuelState, DuelStep } from '../../types/battle.type.js';
import { wait } from '../../utils/wait.js';

const DEFAULT_HIT_REACTION_DELAY_MS = 140;
const DEFAULT_POST_ATTACK_PAUSE_MS = 140;
const DEFAULT_VICTORY_ITERATIONS = 5;
// These strikes make contact halfway through their authored pass.
const MIDPOINT_CONTACT_PRESETS = new Set(['punch', 'kick', 'melee']);
export const DEFAULT_DUEL_MAX_HEALTH = 20;

export type DuelScriptActions<TExpression extends string> = {
	getState: () => DuelState<TExpression>;
	setPhase: (phase: string) => void;
	setExpression: (side: DuelSide, expression: TExpression) => void;
	playPreset: (
		side: DuelSide,
		preset: string,
		playback?: PlaybackOptions,
		holdOnComplete?: boolean,
	) => void;
	idle: (side: DuelSide) => void;
	applyDamage: (side: DuelSide, amount: number) => void;
	markDead: (side: DuelSide) => void;
};

export function asSideMap(
	value: number | DuelHealth | undefined,
	fallback: DuelHealth,
): DuelHealth {
	if (typeof value === 'number') {
		return { left: value, right: value };
	}
	return value ?? fallback;
}

type DuelScript<TExpression extends string> = {
	steps: ReadonlyArray<DuelStep<TExpression>>;
	actions: DuelScriptActions<TExpression>;
	signal: AbortSignal;
};

/** Plays duel steps in order. Rejects with an `AbortError` when `signal` aborts during a wait. */
export async function runDuelScript<TExpression extends string>({
	steps,
	actions: { getState, setPhase, setExpression, playPreset, idle, applyDamage, markDead },
	signal,
}: DuelScript<TExpression>): Promise<void> {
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
				if (getState()[step.side].status === 'dead') {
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
				if (step.revertToIdle !== false && getState()[step.side].status !== 'dead') {
					idle(step.side);
					setExpression(step.side, getState()[step.side].baseExpression);
				}
				break;
			}
			case 'attack': {
				const { attacker, target } = step;
				const targetSide = attacker.side === 'left' ? 'right' : 'left';
				if (getState()[attacker.side].status === 'dead') {
					break;
				}
				const hitPreset = target.preset ?? 'hit';
				const attackDuration = getPresetDurationMs(attacker.preset) ?? 0;
				const hitDelayMs =
					target.delayMs ??
					(MIDPOINT_CONTACT_PRESETS.has(attacker.preset)
						? attackDuration / 2
						: DEFAULT_HIT_REACTION_DELAY_MS);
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

				if (getState()[targetSide].status !== 'dead') {
					playPreset(targetSide, hitPreset, { iterations: 1 as const }, hitPreset === 'knockdown');
					applyDamage(targetSide, target.damage);
				}

				const reactionDuration = getPresetDurationMs(hitPreset, { iterations: 1 as const }) ?? 0;
				const totalDuration = Math.max(attackDuration, hitDelayMs + reactionDuration);
				const remaining = Math.max(0, totalDuration - hitDelayMs);
				if (remaining > 0) {
					// oxlint-disable-next-line no-await-in-loop -- Wait for attack and reaction animations before returning to idle.
					await wait(remaining, signal);
				}
				// oxlint-disable-next-line no-await-in-loop -- Preserve the pause between consecutive attacks.
				await wait(afterMs, signal);

				if (getState()[attacker.side].status !== 'dead') {
					idle(attacker.side);
					setExpression(attacker.side, getState()[attacker.side].baseExpression);
				}

				if (getState()[targetSide].status !== 'dead' && getState()[targetSide].health > 0) {
					idle(targetSide);
					setExpression(targetSide, getState()[targetSide].baseExpression);
				}
				break;
			}
			case 'death': {
				if (getState()[step.side].status === 'dead') {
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
				if (getState()[step.side].status === 'dead') {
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

				if (getState()[step.side].status !== 'dead') {
					idle(step.side);
					setExpression(step.side, getState()[step.side].baseExpression);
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
