// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { useMemo } from 'react';
import { DEFAULT_VIEWPORT } from '../../constants/viewport.js';
import { buildPlacementTransform } from '../../helpers/accessories/placement-transform.js';
import type { SvgAccessoryProps } from '../../types/accessory.type.js';
import { resolveEmbeddedSvgSymbolSource } from '../../utils/svg-symbol-data-url.js';

export function SvgAccessory({
	assetSrc,
	symbolId = '',
	species,
	placement,
	viewport: { x, y, width, height } = DEFAULT_VIEWPORT,
}: SvgAccessoryProps) {
	const resolvedPlacement = placement?.[species];
	const transform = buildPlacementTransform(resolvedPlacement);
	const embeddedSymbolSrc = useMemo(
		() => (symbolId ? resolveEmbeddedSvgSymbolSource({ assetSrc, symbolId }) : undefined),
		[assetSrc, symbolId],
	);
	const imageSrc = embeddedSymbolSrc ?? (symbolId ? '' : assetSrc);
	const fragmentSrc = symbolId && embeddedSymbolSrc == null ? `${assetSrc}#${symbolId}` : '';

	return (
		<g transform={transform}>
			{imageSrc ? (
				<image
					href={imageSrc}
					x={x}
					y={y}
					width={width}
					height={height}
					preserveAspectRatio="xMidYMid meet"
				/>
			) : fragmentSrc ? (
				<use href={fragmentSrc} x={x} y={y} width={width} height={height} />
			) : null}
		</g>
	);
}
