// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { PATTERN_SLOT_ATTRIBUTE } from './data-attributes.js';

export const BETWEEN_TAGS_WHITESPACE_PATTERN: RegExp = />\s+</gu;
export const SVG_WRAPPER_PATTERN: RegExp = /^<svg[^>]*>|<\/svg>$/gu;

export const HEX_COLOR_PATTERN: RegExp = /^#[0-9a-f]{6}$/iu;
export const TEAM_CODE_PATTERN: RegExp = /^[A-Z0-9]{1,4}$/u;
export const SVG_ATTRIBUTE_PATTERN: RegExp = / ([\w:-]+)="([^"]*)"/gu;
export const TEMPLATE_VARIABLE_PATTERN: RegExp = /\{\{(\w+)\}\}/gu;
// RegExp.escape is too new for the browsers this library supports.
const REGEXP_SPECIAL_CHARACTER_PATTERN: RegExp = /[\\^$.*+?()[\]{}|]/gu;

export const PATTERN_SLOT_PATTERN: RegExp = new RegExp(
	`<g ${PATTERN_SLOT_ATTRIBUTE.replaceAll(REGEXP_SPECIAL_CHARACTER_PATTERN, String.raw`\$&`)}="(\\w+)">\\s*</g>`,
	'gu',
);

export const UNSAFE_ID_CHARACTER_PATTERN: RegExp = /[^\w-]/gu;
