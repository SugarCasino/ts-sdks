// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @vitest-environment happy-dom
import type { SuiFrenImageProps } from '@sugarcasino/suifrens-display-system';
import { PRESET_CATALOG } from '../../../src/animation/preset-catalog.js';
import {
	Presets,
	Sit,
	Sprint,
} from '../../../src/components/suifrens/suifren-animations.stories.js';
import { createTestRoot } from '../../helpers/react-dom.js';

vi.mock('@sugarcasino/suifrens-display-system/embed', () => ({
	SuiFrenImage: ({ animation }: SuiFrenImageProps) => (
		<svg data-animation={JSON.stringify(animation)} />
	),
}));

let view: ReturnType<typeof createTestRoot>;
beforeEach(() => {
	view = createTestRoot();
});
afterEach(async () => {
	await view.unmount();
});

describe('Animation previews', () => {
	it('shows each preset once and holds the ten one-shot poses', () => {
		const entries = PRESET_CATALOG.flatMap((group) => group.presets);
		expect(entries).toHaveLength(46);
		expect(new Set(entries.map((entry) => entry.name)).size).toBe(46);
		const held = entries.filter((entry) => entry.config.holdOnComplete === true);
		expect(held.map((entry) => entry.name)).toEqual([
			'sit',
			'stand',
			'slide',
			'waveRightHeld',
			'doubleWaveHeld',
			'knockdown',
			'revive',
			'death',
			'death2',
			'death3',
		]);
		for (const { config, name } of entries.filter((entry) => !held.includes(entry))) {
			expect(config).toEqual({ preset: name, playback: { iterations: 'infinite' } });
		}
	});

	it.each([
		['Sprint', Sprint.Component],
		['catalogue', Presets.Component],
	] as const)(
		'updates both sprint speeds in %s without replacing either actor',
		async (_name, Story) => {
			await view.render(<Story />);
			const actors = view.container.querySelectorAll<SVGSVGElement>(
				'svg[data-animation*="sprint"]',
			);
			expect(actors).toHaveLength(2);
			const slider = view.container.querySelector<HTMLInputElement>('input[type=range]')!;
			act(() => {
				Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
					slider,
					'1.75',
				);
				slider.dispatchEvent(new Event('input', { bubbles: true }));
			});
			for (const actor of actors) {
				expect(actor.isConnected).toBe(true);
				expect(JSON.parse(actor.dataset['animation']!)).toEqual({
					preset: 'sprint',
					playback: { iterations: 'infinite', speed: 1.75 },
				});
			}
		},
	);

	it('replays a held pose in place on both actors', async () => {
		await view.render(<Sit.Component />);
		const actors = view.container.querySelectorAll<SVGSVGElement>('svg[data-animation]');
		expect(actors).toHaveLength(2);
		act(() => {
			view.container.querySelector<HTMLButtonElement>('button[aria-label="Replay Sit"]')!.click();
		});
		for (const actor of actors) {
			expect(actor.isConnected).toBe(true);
			expect(JSON.parse(actor.dataset['animation']!)).toEqual({
				preset: 'sit',
				holdOnComplete: true,
				trigger: 1,
			});
		}
	});
});
