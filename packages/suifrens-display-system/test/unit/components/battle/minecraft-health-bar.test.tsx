// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MinecraftHealthBar } from '../../../../src/components/battle/MinecraftHealthBar.js';

const FULL_FILL = '#ef4444';

function heartFills(health: number, hearts: number, maxHealth = 20) {
	const container = document.createElement('div');
	container.innerHTML = renderToStaticMarkup(
		<MinecraftHealthBar health={health} hearts={hearts} maxHealth={maxHealth} />,
	);
	const counts = Array.from(
		container.querySelectorAll('svg'),
		(heart) => heart.querySelectorAll(`rect[fill="${FULL_FILL}"]`).length,
	);
	const full = Math.max(...counts);
	return counts.map((count) => (count === 0 ? 0 : count === full ? 1 : 0.5));
}

describe('MinecraftHealthBar', () => {
	it('whole heart counts split health evenly', () => {
		expect(heartFills(15, 10)).toEqual([1, 1, 1, 1, 1, 1, 1, 0.5, 0, 0]);
	});

	it('a fractional heart count fills the drawn hearts with the same per-heart health', () => {
		// 2.5 draws 2 hearts, so each heart holds 10 of 20 health.
		expect(heartFills(18, 2.5)).toEqual([1, 0.5]);
		expect(heartFills(20, 2.5)).toEqual([1, 1]);
	});

	it('a maxHealth of zero or below draws empty hearts and reads as zero', () => {
		expect(heartFills(5, 3, 0)).toEqual([0, 0, 0]);
		expect(heartFills(5, 3, -10)).toEqual([0, 0, 0]);
		const container = document.createElement('div');
		container.innerHTML = renderToStaticMarkup(
			<MinecraftHealthBar health={5} maxHealth={-10} showNumbers />,
		);
		expect(container.textContent).toBe('0/0');
	});
});
