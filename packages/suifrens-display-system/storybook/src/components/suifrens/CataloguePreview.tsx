// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from 'react';
import type { SuiFrenImageProps } from '@sugarcasino/suifrens-display-system';
import { SuiFrenImage } from '@sugarcasino/suifrens-display-system/embed';
import type { SuiFrenExpression } from '@sugarcasino/suifrens-display-system/expressions';
import {
	DEFAULT_BULLSHARK_ATTRIBUTES,
	DEFAULT_CAPY_ATTRIBUTES,
} from '../../utils/default-attributes.js';

const species = [
	{ label: 'Bullshark', attributes: DEFAULT_BULLSHARK_ATTRIBUTES },
	{ label: 'Capy', attributes: DEFAULT_CAPY_ATTRIBUTES },
] as const;

type Props = Pick<SuiFrenImageProps, 'accessories' | 'animation'> & {
	title: string;
	children?: ReactNode;
	subtitle?: string;
	expression?: SuiFrenExpression;
};

export function CataloguePreview({
	title,
	subtitle,
	children,
	expression = 'happy',
	...props
}: Props) {
	return (
		<div className="story-panel">
			<div className="flex items-baseline justify-between gap-2">
				<span className="text-sm font-semibold text-slate-800 dark:text-slate-200">{title}</span>
				{subtitle != null && subtitle !== '' && (
					<span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
						{subtitle}
					</span>
				)}
			</div>
			<div className="mt-4 grid grid-cols-2 gap-3">
				{species.map(({ label, attributes }) => (
					<figure key={label} className="flex flex-col items-center gap-2">
						<div className="aspect-square w-full max-w-44">
							<SuiFrenImage
								{...props}
								attributes={{ ...attributes, expression }}
								shadow
								style={{ width: '100%', height: '100%' }}
							/>
						</div>
						<figcaption className="text-xs font-semibold text-slate-600 dark:text-slate-300">
							{label}
						</figcaption>
					</figure>
				))}
			</div>
			{children}
		</div>
	);
}
