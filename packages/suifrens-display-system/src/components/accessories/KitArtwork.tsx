// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { useId } from 'react';
import { UNSAFE_ID_CHARACTER_PATTERN } from '../../constants/patterns.js';
import { RUNNER_ACCESSORY_NAMES } from '../../constants/runner-kit.js';
import { KIT_TEMPLATES } from '../../generated/accessory-assets/kit-templates.js';
import {
	applyValues,
	renderSoccerArtwork,
	RUNNER_BIB_MIRROR_TRANSLATE_X,
} from '../../helpers/kits/kit-template.js';
import { resolveRunnerKit } from '../../helpers/kits/runner-kit.js';
import { resolveSoccerTeamKit } from '../../helpers/kits/soccer-team-kit.js';
import type { AccessoryRendererProps } from '../../types/accessory.type.js';
import type { AnimationPart } from '../../types/animation.type.js';
import { SvgArtwork } from './SvgArtwork.js';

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
		source = renderSoccerArtwork({
			source,
			kit: resolveSoccerTeamKit({ team: soccer?.team ?? soccer?.country, side: soccer?.side }),
			id,
		});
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
