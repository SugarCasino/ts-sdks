// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { parseSvgRoot } from '../../../src/utils/svg-root.js';

describe('parseSvgRoot', () => {
	it('returns React-named root attributes and the inner markup', () => {
		const source = `
			<svg viewBox="0 0 10 10" xml:space="preserve" xmlns:xlink="http://www.w3.org/1999/xlink">
				<g id="a"/>
			</svg>
		`;
		expect(parseSvgRoot(source)).toStrictEqual({
			attributes: {
				viewBox: '0 0 10 10',
				xmlSpace: 'preserve',
				xmlnsXlink: 'http://www.w3.org/1999/xlink',
			},
			innerHtml: '<g id="a"/>',
		});
	});
});
