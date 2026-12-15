// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SuiFrenBattleSprite } from '../../../../src/components/battle/SuiFrenBattleSprite.js';
import { createTestRoot } from '../../../helpers/react-dom.js';

const image = vi.hoisted(() => ({ mounted: vi.fn<() => void>(), unmounted: vi.fn<() => void>() }));

const attributes = {
	mainColor: '6fbbee',
	secondaryColor: 'e6fbff',
	skin: 'basic',
	expression: 'happy',
	earShape: 'default',
} as const;

function MockSuiFrenImage() {
	useEffect(() => {
		image.mounted();
		return () => {
			image.unmounted();
		};
	}, []);
	return <svg data-character />;
}

vi.mock('../../../../src/embed.js', () => ({
	SuiFrenImage: MockSuiFrenImage,
}));

let view: ReturnType<typeof createTestRoot>;

beforeEach(() => {
	vi.useFakeTimers();
	image.mounted.mockClear();
	image.unmounted.mockClear();
	view = createTestRoot();
});

afterEach(async () => {
	await view.unmount();
	vi.useRealTimers();
});

function renderHit(trigger?: string | number | null) {
	return view.render(
		<SuiFrenBattleSprite
			attributes={attributes}
			health={10}
			maxHealth={10}
			{...(trigger != null && { hitFlashTrigger: trigger })}
			imageStyle={{ filter: 'blur(2px)' }}
		/>,
	);
}

function filter() {
	return view.container.querySelector('[data-character]')?.parentElement?.style.filter;
}

function flashFilterIds(container: ParentNode) {
	return Array.from(container.querySelectorAll('filter'), (element) => element.id);
}

async function advance(ms: number) {
	await act(async () => {
		vi.advanceTimersByTime(ms);

		await Promise.resolve();
	});
}

describe('SuiFrenBattleSprite', () => {
	it('renders the health bar only when health is given', () => {
		const withBar = renderToString(
			<SuiFrenBattleSprite attributes={attributes} health={5} maxHealth={10} label="Capy" />,
		);
		const withoutBar = renderToString(<SuiFrenBattleSprite attributes={attributes} />);

		expect(withBar).toContain('Capy');
		expect(withBar).toContain('shape-rendering="crispEdges"');
		expect(withoutBar).not.toContain('shape-rendering="crispEdges"');
		// @ts-expect-error health and maxHealth go together.
		expect(<SuiFrenBattleSprite attributes={attributes} health={5} />).toBeDefined();
	});

	it('a hit flashes for exactly 160ms and preserves the base image filter', async () => {
		await renderHit();
		expect(filter()).toBe('blur(2px)');
		await renderHit(1);
		const [id] = flashFilterIds(view.container);
		expect(id).toMatch(/^hit-flash-red./u);
		expect(filter()).toBe(`blur(2px) url("#${id}")`);
		await advance(159);
		expect(filter()).toContain('hit-flash-red');
		await advance(1);
		expect(filter()).toBe('blur(2px)');
		await renderHit(1);
		expect(filter()).toBe('blur(2px)');
		expect(image.mounted).toHaveBeenCalledTimes(1);
		expect(image.unmounted).not.toHaveBeenCalled();
	});

	it('rapid hits restart the timer without remounting; clearing the trigger lets the current flash finish', async () => {
		await renderHit('first');
		await advance(80);
		await renderHit('next');
		await advance(80);
		expect(filter()).toContain('hit-flash-red');
		await renderHit(null);
		await advance(79);
		expect(filter()).toContain('hit-flash-red');
		await advance(1);
		expect(filter()).toBe('blur(2px)');
		expect(image.mounted).toHaveBeenCalledTimes(1);
	});

	it('unmount cancels the pending flash timer', async () => {
		await renderHit(1);
		expect(vi.getTimerCount()).toBe(1);
		await view.render(null);
		expect(vi.getTimerCount()).toBe(0);
		expect(image.unmounted).toHaveBeenCalledTimes(1);
	});

	it('each sprite references its own hit-flash filter', async () => {
		const sprite = (
			<SuiFrenBattleSprite attributes={attributes} health={10} maxHealth={10} hitFlashTrigger={1} />
		);
		await view.render(
			<>
				{sprite}
				{sprite}
			</>,
		);
		const ids = flashFilterIds(view.container);
		expect(new Set(ids).size).toBe(2);
		const filters = Array.from(
			view.container.querySelectorAll<HTMLElement>('[data-character]'),
			(element) => element.parentElement?.style.filter,
		);
		expect(filters).toEqual(ids.map((id) => `url("#${id}")`));
	});

	it('server-rendered filter ids hydrate without a mismatch', async () => {
		const errors = vi.spyOn(console, 'error');
		const sprite = (
			<SuiFrenBattleSprite attributes={attributes} health={10} maxHealth={10} hitFlashTrigger={1} />
		);
		const container = document.createElement('div');
		container.innerHTML = renderToString(sprite);
		const serverIds = flashFilterIds(container);
		const root = await act(async () => {
			const hydrated = hydrateRoot(container, sprite);
			await Promise.resolve();
			return hydrated;
		});
		expect(flashFilterIds(container)).toEqual(serverIds);
		expect(errors).not.toHaveBeenCalled();
		act(() => {
			root.unmount();
		});
	});
});
