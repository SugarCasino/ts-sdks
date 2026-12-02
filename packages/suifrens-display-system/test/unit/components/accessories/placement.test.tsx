// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

// @vitest-environment happy-dom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ACCESSORIES } from '../../../../src/accessories/index.js';
import { AssetAccessory } from '../../../../src/components/accessories/AssetAccessory.js';
import { EmbeddedAccessory } from '../../../../src/components/accessories/EmbeddedAccessory.js';
import { buildRunnerAccessories } from '../../../../src/helpers/kits/runner-kit.js';

const hat = ACCESSORIES.find((item) => item.name === 'bowler hat')!;

describe('Accessory placement', () => {
	it.each([
		['capy', 'translate(12 -4) rotate(15 1500 1500)'],
		['bullshark', 'translate(-8 3) translate(20 30) scale(2) translate(-20 -30)'],
	] as const)(
		'uses the same character coordinates for inline and external %s artwork',
		(species, expected) => {
			const accessory = {
				...hat,
				renderOptions: {
					viewport: { x: 8, y: 7, width: 900, height: 800 },
					placement: {
						capy: { x: 12, y: -4, rotation: 15 },
						bullshark: { x: -8, y: 3, scale: 2, originX: 20, originY: 30 },
					},
				},
			};
			const container = document.createElement('div');
			container.innerHTML = renderToStaticMarkup(
				<svg>
					<EmbeddedAccessory species={species} accessory={accessory} />
					<AssetAccessory species={species} accessory={accessory} />
				</svg>,
			);
			expect(container.querySelector('svg svg')?.getAttribute('transform')).toBe(expected);
			expect(container.querySelector('image, use')?.parentElement?.getAttribute('transform')).toBe(
				expected,
			);
		},
	);

	it('renders no external artwork for an accessory name that is not in the manifest', () => {
		const accessory = { ...hat, name: 'constructor', renderOptions: {} };
		const markup = renderToStaticMarkup(
			<svg>
				<AssetAccessory species="capy" accessory={accessory} />
			</svg>,
		);
		expect(markup).not.toMatch(/<(?:image|use)\b/u);
	});

	it('preserves default inline markup for an unconfigured species', () => {
		const accessory = { ...hat, renderOptions: { placement: { capy: { x: 12 } } } };
		const original = renderToStaticMarkup(
			<EmbeddedAccessory species="bullshark" accessory={hat} />,
		);
		expect(original).toContain('<svg');
		expect(
			renderToStaticMarkup(<EmbeddedAccessory species="bullshark" accessory={accessory} />),
		).toBe(original);
	});

	it('applies placement to inline kit templates', () => {
		const headband = buildRunnerAccessories().find((item) => item.name === 'runner headband')!;
		const accessory = {
			...headband,
			renderOptions: { ...headband.renderOptions, placement: { bullshark: { y: 5 } } },
		};
		const container = document.createElement('div');
		container.innerHTML = renderToStaticMarkup(
			<EmbeddedAccessory species="bullshark" accessory={accessory} />,
		);
		expect(container.querySelector('svg')?.getAttribute('transform')).toBe('translate(0 5)');
	});
});
