// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { useMemo } from 'react';
import { AnimatedAccessory } from '../../animation/AnimatedAccessory.js';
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
}: ArtworkProps & {
	fallbackPart?: AnimationPart | undefined;
}) {
	return (
		<AnimatedAccessory key={source} fallbackPart={fallbackPart}>
			<ArtworkElement source={source} viewport={viewport} placement={placement} />
		</AnimatedAccessory>
	);
}
