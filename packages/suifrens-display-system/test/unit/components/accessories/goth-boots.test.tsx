// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ACCESSORIES } from '../../../../src/accessories/index.js';
import { EmbeddedAccessory } from '../../../../src/components/accessories/EmbeddedAccessory.js';
import { BOOT_SIDE_ATTRIBUTE } from '../../../../src/constants/data-attributes.js';

describe('Goth boots', () => {
	it('individual goth boots contain only the requested geometry, without clipping', () => {
		const both = document.createElement('div');
		both.innerHTML = renderToStaticMarkup(
			<EmbeddedAccessory
				species="capy"
				accessory={ACCESSORIES.find((item) => item.name === 'goth boots')!}
			/>,
		);
		const paths = [...both.querySelectorAll('path')];
		expect(paths).toHaveLength(10);
		for (const [side, start] of [
			['left', 5],
			['right', 0],
		] as const) {
			const container = document.createElement('div');
			container.innerHTML = renderToStaticMarkup(
				<EmbeddedAccessory
					species="capy"
					accessory={ACCESSORIES.find((item) => item.name === side + ' goth boot')!}
				/>,
			);
			expect(container.querySelector('clipPath')).toBeNull();
			expect(container.querySelectorAll(`[${BOOT_SIDE_ATTRIBUTE}="${side}"] path`)).toHaveLength(5);
			const expected = paths.slice(start, start + 5);
			expect([...container.querySelectorAll('path')].map((path) => path.outerHTML)).toEqual(
				expected.map((path) => path.outerHTML),
			);
		}
	});

	it.each(['left', 'right'])('generated %s goth boot symbols exclude the opposite boot', (side) => {
		const svg = readFileSync(`src/generated/accessory-assets/svg/${side}-goth-boot.svg`, 'utf8');
		const container = document.createElement('div');
		container.innerHTML = svg;
		for (const symbol of container.querySelectorAll('symbol')) {
			expect(symbol.querySelector('clipPath')).toBeNull();
			expect(symbol.querySelectorAll(`[${BOOT_SIDE_ATTRIBUTE}="${side}"] path`)).toHaveLength(5);
			expect(symbol.querySelectorAll('path')).toHaveLength(5);
		}
	});
});
