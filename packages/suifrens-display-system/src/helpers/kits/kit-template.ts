// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import {
	PATTERN_SLOT_PATTERN,
	SVG_WRAPPER_PATTERN,
	TEMPLATE_VARIABLE_PATTERN,
} from '../../constants/patterns.js';
import { KIT_TEMPLATES } from '../../generated/accessory-assets/kit-templates.js';
import type { SoccerTeamKit } from '../../types/soccer-kit.type.js';
import { contrastColor } from '../../utils/color.js';

const SOCCER_KIT_LABEL_SCALE = 1.24;
const SOCCER_KIT_SHORT_LABEL_MAX_LENGTH = 2;
const SOCCER_KIT_LABEL_BASE_WIDTH = 56;
const SHORT_SOCCER_LABEL = { fontSize: 35, widthRatio: 0.68 };
const LONG_SOCCER_LABEL = { fontSize: 28, widthRatio: 0.74 };
export const RUNNER_BIB_MIRROR_TRANSLATE_X = 393;

export function applyValues(source: string, values: Record<string, string | number>): string {
	// Only validated colors, codes, numbers and internal SVG transforms are substituted.
	return source.replaceAll(TEMPLATE_VARIABLE_PATTERN, (_, key: string) => String(values[key]));
}

type SoccerArtwork = { source: string; kit: SoccerTeamKit; id: string };

export function renderSoccerArtwork({ source, kit, id }: SoccerArtwork): string {
	const code = kit.code === 'GLOBAL' ? 'GLO' : kit.code;
	const labelStyle =
		code.length > SOCCER_KIT_SHORT_LABEL_MAX_LENGTH ? LONG_SOCCER_LABEL : SHORT_SOCCER_LABEL;
	const patterns = KIT_TEMPLATES['patterns/' + kit.pattern];
	const artwork = source.replaceAll(PATTERN_SLOT_PATTERN, (_, slot: string) => {
		const pattern = patterns?.[slot];
		if (pattern == null || pattern === '') {
			throw new Error(`Missing SVG pattern ${kit.pattern}/${slot}`);
		}
		return pattern.trim().replace(SVG_WRAPPER_PATTERN, '');
	});
	return applyValues(artwork, {
		id,
		code: kit.code,
		primary: kit.primary,
		secondary: kit.secondary,
		accent: kit.accent,
		pattern: kit.pattern,
		label: code,
		fontSize: labelStyle.fontSize * SOCCER_KIT_LABEL_SCALE,
		textLength: SOCCER_KIT_LABEL_BASE_WIDTH * SOCCER_KIT_LABEL_SCALE * labelStyle.widthRatio,
		primaryContrast: contrastColor(kit.primary),
		secondaryContrast: contrastColor(kit.secondary),
	});
}
