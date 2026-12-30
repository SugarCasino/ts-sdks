// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { type ReactElement, type SVGProps, useCallback, useRef } from 'react';
import { ANIMATION_PART_ATTRIBUTE } from '../constants/data-attributes.js';
import { isAnimationPart } from '../helpers/animation/parts.js';
import type { AccessoryType } from '../types/accessory.type.js';
import type { AnimationPart } from '../types/animation.type.js';
import { useAnimationStore } from './AnimationContext.js';

type AnimatedAccessoryProps = {
	/** A `<g>` is animated directly. Any other element is wrapped in one. */
	children: ReactElement<SVGProps<SVGGElement>>;
	fallbackPart?: AnimationPart | undefined;
	type?: AccessoryType | undefined;
};

export function AnimatedAccessory({ children, fallbackPart, type }: AnimatedAccessoryProps) {
	const isHandheld = type === 'object';
	const store = useAnimationStore();
	const release = useRef<(() => void) | null>(null);
	const attach = useCallback(
		(svgElement: SVGGraphicsElement | null) => {
			release.current?.();
			release.current = null;
			if (!store || !svgElement) {
				return;
			}
			// Mark the subtree root even without a fallback part, so the lookup below finds it.
			svgElement.setAttribute(ANIMATION_PART_ATTRIBUTE, fallbackPart ?? '');

			// Named groups directly inside this subtree animate as their own part; nested
			// subtrees register themselves. Otherwise the whole subtree follows its fallback part.
			const registrations: Array<() => void> = [];
			for (const target of svgElement.querySelectorAll<SVGGraphicsElement>(
				`[${ANIMATION_PART_ATTRIBUTE}]`,
			)) {
				const part = target.getAttribute(ANIMATION_PART_ATTRIBUTE);
				if (
					isAnimationPart(part) &&
					target.parentElement?.closest(`[${ANIMATION_PART_ATTRIBUTE}]`) === svgElement
				) {
					registrations.push(store.registerElement({ part, element: target, isHandheld }));
				}
			}

			if (registrations.length === 0 && fallbackPart) {
				registrations.push(
					store.registerElement({ part: fallbackPart, element: svgElement, isHandheld }),
				);
			}

			release.current = () => {
				registrations.forEach((cleanup) => {
					cleanup();
				});
			};
		},
		[store, fallbackPart, isHandheld],
	);

	const partAttribute = { [ANIMATION_PART_ATTRIBUTE]: fallbackPart };
	if (children.type === 'g') {
		return <g {...children.props} key={children.key} ref={attach} {...partAttribute} />;
	}

	return (
		<g ref={attach} {...partAttribute}>
			{children}
		</g>
	);
}
