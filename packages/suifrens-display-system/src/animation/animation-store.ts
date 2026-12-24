// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { airborneShadowStyle } from '../helpers/animation/airborne-shadow.js';
import {
	composePartTransform,
	setTransformAttribute,
} from '../helpers/animation/compose-part-transform.js';
import type {
	AnimationPart,
	AnimationRegistration,
	AnimationTarget,
	PartPose,
} from '../types/animation.type.js';

type ElementRegistration = {
	references: number;
	unregister: () => void;
};

type ElementTarget = Pick<AnimationTarget, 'part' | 'element'> & {
	isHandheld?: boolean | undefined;
};

type PartRegistration = {
	part: AnimationPart;
	registration: AnimationRegistration;
};

type TargetListener = (target: AnimationTarget, change: 'add' | 'remove') => void;

export class AnimationStore {
	private registrations = new Map<AnimationPart, Set<AnimationRegistration>>();
	private targetListeners = new Set<TargetListener>();
	private poses = new Map<AnimationPart, PartPose>();
	private elementRegistrations = new WeakMap<
		SVGGraphicsElement,
		Map<AnimationPart, ElementRegistration>
	>();

	private airborneShadows = new Set<SVGGElement>();

	registerAirborneShadow(element: SVGGElement): () => void {
		this.airborneShadows.add(element);
		this.updateAirborneShadows();
		return () => {
			this.airborneShadows.delete(element);
		};
	}

	getAirborneShadows(): ReadonlySet<SVGGElement> {
		return this.airborneShadows;
	}

	private updateAirborneShadows(): void {
		if (this.airborneShadows.size === 0) {
			return;
		}
		const { transform, opacity } = airborneShadowStyle(this.poses.get('body'));
		for (const element of this.airborneShadows) {
			element.setAttribute('transform', transform);
			element.setAttribute('opacity', String(opacity));
		}
	}

	registerElement({ part, element, isHandheld = false }: ElementTarget): () => void {
		let partRegistrations = this.elementRegistrations.get(element);
		if (!partRegistrations) {
			partRegistrations = new Map();
			this.elementRegistrations.set(element, partRegistrations);
		}
		let registration = partRegistrations.get(part);
		if (!registration) {
			const baseTransform = element.getAttribute('transform') ?? undefined;
			const unregister = this.register(part, { element, baseTransform, isHandheld });
			const target = { part, element, baseTransform, isHandheld };
			for (const listener of this.targetListeners) {
				listener(target, 'add');
			}
			registration = {
				references: 0,
				unregister: () => {
					unregister();
					// React can reattach the same SVG element after releasing its ref.
					setTransformAttribute(element, baseTransform);
					for (const listener of this.targetListeners) {
						listener(target, 'remove');
					}
				},
			};
			partRegistrations.set(part, registration);
		}
		registration.references++;
		return () => {
			registration.references -= 1;
			if (!registration.references) {
				registration.unregister();
				partRegistrations.delete(part);
			}
		};
	}

	private register(part: AnimationPart, registration: AnimationRegistration): () => void {
		const existing = this.registrations.get(part);
		if (existing) {
			existing.add(registration);
		} else {
			this.registrations.set(part, new Set([registration]));
		}
		this.updateTransform({ part, registration });
		return () => {
			const collection = this.registrations.get(part);
			if (!collection) {
				return;
			}
			collection.delete(registration);
			if (collection.size === 0) {
				this.registrations.delete(part);
			}
		};
	}

	setPoses(poses: Map<AnimationPart, PartPose>): void {
		this.poses = new Map(poses);
		this.updateAirborneShadows();
		for (const part of this.registrations.keys()) {
			this.notify(part);
		}
	}

	clear(): void {
		if (this.poses.size === 0) {
			return;
		}
		this.poses.clear();
		this.updateAirborneShadows();
		for (const part of this.registrations.keys()) {
			this.notify(part);
		}
	}

	getAnimationTargets(): Array<AnimationTarget> {
		return Array.from(this.registrations.entries()).flatMap(([part, registrations]) =>
			Array.from(registrations, ({ element, baseTransform, isHandheld }) => ({
				part,
				element,
				baseTransform,
				isHandheld,
			})),
		);
	}

	subscribeTargets(listener: TargetListener): () => void {
		this.targetListeners.add(listener);
		return () => {
			this.targetListeners.delete(listener);
		};
	}

	private notify(part: AnimationPart): void {
		const registrations = this.registrations.get(part);
		if (!registrations) {
			return;
		}
		for (const registration of registrations) {
			this.updateTransform({ part, registration });
		}
	}

	private updateTransform({ part, registration }: PartRegistration): void {
		const transform = composePartTransform({
			part,
			baseTransform: registration.baseTransform,
			poses: this.poses,
			isHandheld: registration.isHandheld,
		});
		if (registration.lastTransform === transform) {
			return;
		}
		registration.lastTransform = transform;
		registration.element.setAttribute('transform', transform);
	}
}
