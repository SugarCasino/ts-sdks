// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import {
	isValidElement,
	type ReactElement,
	type Ref,
	useCallback,
	useImperativeHandle,
	useRef,
} from 'react';
import { ANIMATION_PART_ATTRIBUTE } from '../constants/data-attributes.js';
import { isAnimationPart } from '../helpers/animation/parts.js';
import type { AnimationPart } from '../types/animation.type.js';
import { useAnimationStore } from './AnimationContext.js';

type AnimatedAccessoryProps = {
	children: ReactElement;
	fallbackPart?: AnimationPart | undefined;
	skipArmRoll?: boolean | undefined;
};

const REACT_FORWARD_REF_TYPE = Symbol.for('react.forward_ref');
const REACT_MEMO_TYPE = Symbol.for('react.memo');

function canAttachRefToType(type: unknown): boolean {
	if (typeof type === 'string') {
		return true;
	}
	if (typeof type === 'function') {
		const prototype: unknown = type.prototype;
		return (
			typeof prototype === 'object' &&
			prototype != null &&
			'isReactComponent' in prototype &&
			Boolean(prototype.isReactComponent)
		);
	}
	if (typeof type !== 'object' || type == null || !('$$typeof' in type)) {
		return false;
	}
	return (
		type.$$typeof === REACT_FORWARD_REF_TYPE ||
		(type.$$typeof === REACT_MEMO_TYPE && 'type' in type && canAttachRefToType(type.type))
	);
}

function getElementRef(element: ReactElement): Ref<SVGElement> | undefined {
	// React 19 stores refs in props; React 18 stores them on the element.
	// Inspect data properties so neither version's deprecated getter is invoked.
	const propsRef: TypedPropertyDescriptor<Ref<SVGElement>> | undefined =
		Object.getOwnPropertyDescriptor(element.props, 'ref');
	if (propsRef && 'value' in propsRef) {
		return propsRef.value;
	}
	const elementRef: TypedPropertyDescriptor<Ref<SVGElement>> | undefined =
		Object.getOwnPropertyDescriptor(element, 'ref');
	return elementRef && 'value' in elementRef ? elementRef.value : undefined;
}

export function AnimatedAccessory({ children, fallbackPart, skipArmRoll }: AnimatedAccessoryProps) {
	const store = useAnimationStore();
	const localRef = useRef<SVGGraphicsElement | null>(null);
	const childRef =
		isValidElement(children) && canAttachRefToType(children.type)
			? getElementRef(children)
			: undefined;
	// Update external refs after every commit, including child key/type changes.
	useImperativeHandle(childRef, () => localRef.current!);

	const release = useRef<(() => void) | null>(null);
	const attach = useCallback(
		(svgElement: SVGGraphicsElement | null) => {
			release.current?.();
			release.current = null;
			localRef.current = svgElement;
			if (!store || !svgElement) {
				return;
			}
			// Forwarded components can expose an SVG ref without forwarding data attributes.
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
					registrations.push(store.registerElement({ part, element: target, skipArmRoll }));
				}
			}

			if (registrations.length === 0 && fallbackPart) {
				registrations.push(
					store.registerElement({ part: fallbackPart, element: svgElement, skipArmRoll }),
				);
			}

			release.current = () => {
				registrations.forEach((cleanup) => {
					cleanup();
				});
			};
		},
		[store, fallbackPart, skipArmRoll],
	);

	if (!isValidElement<Record<string, unknown>>(children)) {
		return children;
	}

	const partAttribute = { [ANIMATION_PART_ATTRIBUTE]: fallbackPart };
	if (canAttachRefToType(children.type)) {
		const Child = children.type;
		return <Child {...children.props} key={children.key} ref={attach} {...partAttribute} />;
	}

	return (
		<g ref={attach} {...partAttribute}>
			{children}
		</g>
	);
}
