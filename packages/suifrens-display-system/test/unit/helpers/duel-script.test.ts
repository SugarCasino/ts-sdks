// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPresetDurationMs } from '../../../src/animation/presets/index.js';
import {
	type PlayPresetOptions,
	runDuelScript,
	type SetPhaseOptions,
} from '../../../src/helpers/battle/duel-script.js';
import type { DuelState, DuelStep } from '../../../src/types/battle.type.js';

const attack: DuelStep = {
	type: 'attack',
	label: 'Punch',
	attacker: { side: 'left', preset: 'punch' },
	target: { damage: 3, preset: 'hit', delayMs: 40 },
	afterMs: 10,
};

function createActions() {
	const calls: Array<string> = [];
	const fighter = {
		health: 10,
		maxHealth: 10,
		expression: 'happy',
		baseExpression: 'happy',
		status: 'alive' as const,
		animation: { preset: 'idle' as const },
	};
	const state: DuelState = {
		left: { ...fighter },
		right: { ...fighter },
		phase: 'ready',
		label: 'Duel',
		running: true,
	};
	return {
		calls,
		actions: {
			getState: () => state,
			setPhase: ({ phase, label }: SetPhaseOptions) =>
				calls.push(label == null ? `phase ${phase}` : `phase ${phase} ${label}`),
			setExpression: (side: string, expression: string) =>
				calls.push(`expression ${side} ${expression}`),
			playPreset: ({ side, preset }: PlayPresetOptions) => calls.push(`play ${side} ${preset}`),
			idle: (side: string) => calls.push(`idle ${side}`),
			applyDamage: (side: string, amount: number) => calls.push(`damage ${side} ${amount}`),
			markDead: (side: string) => calls.push(`dead ${side}`),
		},
	};
}

describe('runDuelScript', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('hits the target after the delay and returns both fighters to idle', async () => {
		vi.useFakeTimers();
		const { calls, actions } = createActions();
		const run = runDuelScript({ steps: [attack], actions, signal: new AbortController().signal });

		expect(calls).toEqual(['phase attack Punch', 'play left punch']);
		await vi.advanceTimersByTimeAsync(40);
		expect(calls.slice(2)).toEqual(['play right hit', 'damage right 3']);
		const animationsLeft = Math.max(
			getPresetDurationMs({ preset: 'punch' })! - 40,
			getPresetDurationMs({ preset: 'hit' })!,
		);
		await vi.advanceTimersByTimeAsync(animationsLeft + 9);
		expect(calls).toHaveLength(4);
		await vi.advanceTimersByTimeAsync(1);
		await run;
		expect(calls.slice(4)).toEqual([
			'idle left',
			'expression left happy',
			'idle right',
			'expression right happy',
			'phase complete',
		]);
	});

	it.each([
		['punch', 210],
		['kick', 280],
		['melee', 260],
	] as const)(
		'synchronizes %s damage with the strike unless the scene specifies its own delay',
		async (preset, impact) => {
			vi.useFakeTimers();
			const { calls, actions } = createActions();
			const run = runDuelScript({
				steps: [
					{
						type: 'attack',
						label: 'Strike',
						attacker: { side: 'left', preset },
						target: { damage: 2 },
					},
				],
				actions,
				signal: new AbortController().signal,
			});
			await vi.advanceTimersByTimeAsync(impact - 1);
			expect(calls).not.toContain('damage right 2');
			await vi.advanceTimersByTimeAsync(1);
			expect(calls).toContain('damage right 2');
			await vi.runAllTimersAsync();
			await run;
		},
	);

	it('rejects with an AbortError and skips later steps when aborted', async () => {
		vi.useFakeTimers();
		const { calls, actions } = createActions();
		const controller = new AbortController();
		const run = runDuelScript({
			steps: [{ type: 'wait', ms: 100 }, attack],
			actions,
			signal: controller.signal,
		});

		controller.abort();
		await expect(run).rejects.toMatchObject({ name: 'AbortError' });
		expect(calls).toEqual(['phase wait']);
		expect(vi.getTimerCount()).toBe(0);
	});

	it('rejects an unknown step with a RangeError', async () => {
		const { actions } = createActions();

		await expect(
			runDuelScript({
				// @ts-expect-error -- Deliberately unknown step type.
				steps: [{ type: 'dance' }],
				actions,
				signal: new AbortController().signal,
			}),
		).rejects.toThrow(new RangeError('Unknown duel step: {"type":"dance"}'));
	});
});
