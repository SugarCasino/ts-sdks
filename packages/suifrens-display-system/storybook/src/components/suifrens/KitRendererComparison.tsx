// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SuiFrenImageProps } from '@sugarcasino/suifrens-display-system';
import { RENDERERS } from './renderers.js';

export function KitRendererComparison(props: SuiFrenImageProps) {
	return (
		<div className="grid grid-cols-2 gap-3">
			{RENDERERS.map(({ label, Renderer }) => (
				<figure key={label} className="story-tile grid justify-items-center gap-2 p-2">
					<Renderer {...props} style={{ width: '100%', ...props.style }} />
					<figcaption className="text-xs font-semibold text-slate-600 dark:text-slate-300">
						{label}
					</figcaption>
				</figure>
			))}
		</div>
	);
}
