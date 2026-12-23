// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { useMemo } from 'react';
import { AnimatedAccessory } from '../../animation/AnimatedAccessory.js';
import { ANIMATION_PART_ATTRIBUTE } from '../../constants/data-attributes.js';
import { buildPlacementTransform } from '../../helpers/accessories/placement-transform.js';
import type { AccessoryPlacement, AccessoryViewport } from '../../types/accessory.type.js';
import type { AnimationPart } from '../../types/animation.type.js';
import { parseSvgRoot } from '../../utils/svg-root.js';

type ArtworkProps = {
	source: string;
	viewport?: AccessoryViewport | undefined;
	placement?: AccessoryPlacement | undefined;
};

// Preserve the authored viewBox and expose limb groups to the animation store.
function ArtworkElement({ source, viewport, placement }: ArtworkProps) {
	const { attributes: svgAttributes, content } = useMemo(() => {
		const { attributes, innerHtml } = parseSvgRoot(source);
		return { attributes, content: { __html: innerHtml } };
	}, [source]);
	const transform = [buildPlacementTransform(placement), svgAttributes['transform']]
		.filter(Boolean)
		.join(' ');
	return (
		<svg
			{...svgAttributes}
			transform={transform || undefined}
			x={viewport?.x ?? svgAttributes['x']}
			y={viewport?.y ?? svgAttributes['y']}
			width={viewport?.width ?? svgAttributes['width']}
			height={viewport?.height ?? svgAttributes['height']}
			dangerouslySetInnerHTML={content}
		/>
	);
}

// A new SVG subtree needs fresh limb registrations when the outfit or its colors change.
export function SvgArtwork({
	source,
	viewport,
	placement,
	fallbackPart,
	skipArmRoll,
}: ArtworkProps & {
	fallbackPart?: AnimationPart | undefined;
	skipArmRoll?: boolean | undefined;
}) {
	// A named limb already carries its own pivot. Naming its wrapper as well
	// makes SVG consumers apply the pose in the outer canvas coordinates.
	const wrapperPart =
		fallbackPart && source.includes(`${ANIMATION_PART_ATTRIBUTE}="${fallbackPart}"`)
			? undefined
			: fallbackPart;
	return (
		<AnimatedAccessory key={source} fallbackPart={wrapperPart} skipArmRoll={skipArmRoll}>
			<ArtworkElement source={source} viewport={viewport} placement={placement} />
		</AnimatedAccessory>
	);
}
