// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { BETWEEN_TAGS_WHITESPACE_PATTERN, SVG_ATTRIBUTE_PATTERN } from '../constants/patterns.js';

/** Splits SVG markup into its root attributes, renamed for React, and its inner markup. */
export function parseSvgRoot(source: string): {
	attributes: Record<string, string>;
	innerHtml: string;
} {
	const svg = source.trim().replace(BETWEEN_TAGS_WHITESPACE_PATTERN, '><');
	const end = svg.indexOf('>');
	const attributes: Record<string, string> = {};
	for (const [, name, value] of svg.slice(0, end).matchAll(SVG_ATTRIBUTE_PATTERN)) {
		if (name == null || name === '' || value == null) {
			continue;
		}
		attributes[name === 'xml:space' ? 'xmlSpace' : name === 'xmlns:xlink' ? 'xmlnsXlink' : name] =
			value;
	}
	return { attributes, innerHtml: svg.slice(end + 1, -'</svg>'.length) };
}
