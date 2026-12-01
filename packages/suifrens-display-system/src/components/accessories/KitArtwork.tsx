// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { useId } from 'react';
import {
	PATTERN_SLOT_PATTERN,
	SVG_WRAPPER_PATTERN,
	TEMPLATE_VARIABLE_PATTERN,
	UNSAFE_ID_CHARACTER_PATTERN,
} from '../../constants/patterns.js';
import { KIT_TEMPLATES } from '../../generated/accessory-assets/kit-templates.js';
import { resolveRunnerKit, RUNNER_ACCESSORY_NAMES } from '../../helpers/kits/runner-kit.js';
import { contrastColor, resolveSoccerTeamKit } from '../../helpers/kits/soccer-team-kit.js';
import type { AccessoryRendererProps } from '../../types/accessory.type.js';
import type { AnimationPart } from '../../types/animation.type.js';
import type { SoccerTeamKit } from '../../types/soccer-kit.type.js';
import { SvgArtwork } from './SvgArtwork.js';

const SOCCER_KIT_LABEL_SCALE = 1.24;
const SOCCER_KIT_SHORT_LABEL_MAX_LENGTH = 2;
const SOCCER_KIT_LABEL_BASE_WIDTH = 56;
const SHORT_SOCCER_LABEL = { fontSize: 35, widthRatio: 0.68 };
const LONG_SOCCER_LABEL = { fontSize: 28, widthRatio: 0.74 };
const RUNNER_BIB_MIRROR_TRANSLATE_X = 393;

function applyValues(source: string, values: Record<string, string | number>): string {
	// Only validated colors, codes, numbers and internal SVG transforms are substituted.
	return source.replaceAll(TEMPLATE_VARIABLE_PATTERN, (_, key: string) => String(values[key]));
}

function renderSoccerArtwork(source: string, kit: SoccerTeamKit, id: string): string {
	const code = kit.code === 'GLOBAL' ? 'GLO' : kit.code;
	const labelStyle =
		code.length > SOCCER_KIT_SHORT_LABEL_MAX_LENGTH ? LONG_SOCCER_LABEL : SHORT_SOCCER_LABEL;
	const patterns = KIT_TEMPLATES['patterns/' + kit.pattern];
	source = source.replaceAll(PATTERN_SLOT_PATTERN, (_, slot: string) => {
		const pattern = patterns?.[slot];
		if (pattern == null || pattern === '') {
			throw new Error(`Missing SVG pattern ${kit.pattern}/${slot}`);
		}
		return pattern.trim().replace(SVG_WRAPPER_PATTERN, '');
	});
	return applyValues(source, {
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

export function KitArtwork({
	accessory: { name, renderOptions },
	species,
	layer,
	fallbackPart,
}: AccessoryRendererProps & { fallbackPart?: AnimationPart | undefined }) {
	const id = useId().replaceAll(
		UNSAFE_ID_CHARACTER_PATTERN,
		(c) => '-' + c.codePointAt(0)!.toString(16) + '-',
	);
	const layers = KIT_TEMPLATES[name];
	if (!layers) {
		return null;
	}
	let source = layers[layer ?? 'default'] ?? layers['default'];
	if (source == null) {
		return null;
	}
	const options = renderOptions.kit;
	if (RUNNER_ACCESSORY_NAMES.has(name)) {
		const kit = resolveRunnerKit(options?.type === 'runner' ? options : undefined);
		source = applyValues(layers[species] ?? source, {
			id,
			color: kit.color,
			number: kit.number,
			bibTransform: kit.mirrorBib
				? `translate(${RUNNER_BIB_MIRROR_TRANSLATE_X} 0) scale(-1 1)`
				: '',
		});
	} else {
		const soccer = options?.type === 'soccer' ? options : undefined;
		source = renderSoccerArtwork(
			source,
			resolveSoccerTeamKit(soccer?.team ?? soccer?.country, soccer?.side),
			id,
		);
	}
	return (
		<SvgArtwork
			source={source}
			viewport={renderOptions.viewport}
			placement={renderOptions.placement?.[species]}
			fallbackPart={fallbackPart}
		/>
	);
}
