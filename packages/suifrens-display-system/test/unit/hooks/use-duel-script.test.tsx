// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { act, StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useDuelScript } from '../../../src/hooks/use-duel-script.js';
import type { DuelScript } from '../../../src/types/battle.type.js';
import { createTestRoot } from '../../helpers/react-dom.js';

const script: DuelScript = { name: 'Duel', steps: [{ type: 'wait', ms: 100, label: 'Waiting' }] };
const baseExpression = { left: 'happy', right: 'happy' };

function Duel({
	autoStart = false,
	disabled = false,
}: {
	autoStart?: boolean;
	disabled?: boolean;
}) {
	const { state, restart } = useDuelScript({ script, baseExpression, autoStart, disabled });
	return (
		<button onClick={restart}>
			{state.running ? 'Running' : 'Stopped'}: {state.phase} {state.label}
		</button>
	);
}

function InlineDuel() {
	const { state } = useDuelScript({
		script: { name: 'Inline', steps: [{ type: 'wait', ms: 100, label: 'Waiting' }] },
		baseExpression,
	});
	return (
		<output>
			{state.running ? 'Running' : 'Stopped'}: {state.phase} {state.label}
		</output>
	);
}

describe('useDuelScript', () => {
	it.each([
		{ autoStart: true, disabled: true },
		{ autoStart: false, disabled: false },
	])('stops an automatic duel when autoStart=$autoStart and disabled=$disabled', async (props) => {
		vi.useFakeTimers();
		const view = createTestRoot();
		try {
			await view.render(<Duel autoStart />);
			expect(view.container.textContent).toBe('Running: wait Waiting');
			await view.render(<Duel {...props} />);
			expect(vi.getTimerCount()).toBe(0);
			expect(view.container.textContent).toBe('Stopped: wait Waiting');
		} finally {
			await view.unmount();
			vi.useRealTimers();
		}
	});

	it('is ready under the script name until the duel starts', async () => {
		const view = createTestRoot();
		try {
			await view.render(<Duel />);
			expect(view.container.textContent).toBe('Stopped: ready Duel');
		} finally {
			await view.unmount();
		}
	});

	it('clears a manually started wait on unmount', async () => {
		vi.useFakeTimers();
		const view = createTestRoot();
		try {
			await view.render(<Duel />);
			act(() => {
				view.container.querySelector('button')!.click();
			});
			expect(vi.getTimerCount()).toBeGreaterThan(0);
			await view.render(null);
			expect(vi.getTimerCount()).toBe(0);
		} finally {
			await view.unmount();
			vi.useRealTimers();
		}
	});

	it('an interrupted duel cannot mark its replacement as finished', async () => {
		vi.useFakeTimers();
		const view = createTestRoot();
		try {
			await view.render(
				<StrictMode>
					<Duel />
				</StrictMode>,
			);
			const button = view.container.querySelector('button')!;
			await act(async () => {
				button.click();

				await Promise.resolve();
			});
			await act(async () => vi.advanceTimersByTimeAsync(50));
			await act(async () => {
				button.click();

				await Promise.resolve();
			});
			await act(async () => vi.advanceTimersByTimeAsync(50));
			expect(button.textContent).toBe('Running: wait Waiting');
			await act(async () => vi.advanceTimersByTimeAsync(50));
			expect(button.textContent).toBe('Stopped: complete ');
		} finally {
			await view.unmount();
			vi.useRealTimers();
		}
	});

	it('an inline script with unchanged steps runs once to completion', async () => {
		vi.useFakeTimers();
		const view = createTestRoot();
		try {
			await view.render(<InlineDuel />);
			await act(async () => vi.advanceTimersByTimeAsync(100));
			expect(view.container.textContent).toBe('Stopped: complete ');
		} finally {
			await view.unmount();
			vi.useRealTimers();
		}
	});

	it.each([
		['left', 'right'],
		['right', 'left'],
	] as const)('an attack from %s hits %s after the delay', async (side, opponent) => {
		const attack: DuelScript = {
			name: 'Counter',
			steps: [
				{
					type: 'attack',
					label: 'Punch',
					attacker: { side, preset: 'punch', expression: 'angry' },
					target: { damage: 3, preset: 'knockdown', delayMs: 40 },
				},
			],
		};
		function Attack() {
			const { state } = useDuelScript({ script: attack, baseExpression, maxHealth: 10 });
			return <output>{JSON.stringify(state)}</output>;
		}
		vi.useFakeTimers();
		const view = createTestRoot();
		try {
			await view.render(<Attack />);
			const state = (): unknown => JSON.parse(view.container.textContent);
			await act(async () => vi.advanceTimersByTimeAsync(39));
			expect(state()).toMatchObject({
				[side]: { expression: 'angry', animation: { preset: 'punch' } },
				[opponent]: { health: 10 },
			});
			await act(async () => vi.advanceTimersByTimeAsync(1));
			expect(state()).toMatchObject({
				[side]: { health: 10 },
				[opponent]: { health: 7, animation: { preset: 'knockdown' } },
			});
		} finally {
			await view.unmount();
			vi.useRealTimers();
		}
	});
});
