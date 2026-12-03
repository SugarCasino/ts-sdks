// Original character renderer by Mysten Labs. Sugar adapted it and added gesture support.
// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef } from 'react';
import { AnimatedAccessory } from '../animation/AnimatedAccessory.js';
import { useAnimationShadow, useAnimationStore } from '../animation/AnimationContext.js';
import { SUIFREN_CANVAS_SIZE } from '../constants/viewport.js';

const SHADOW_OPACITY = 0.3;
const SHADOW_CENTER = { x: 1400.4, y: 2615.2 };
const SHADOW_RADII = { x: 472.8, y: 130.6 };
const SHADOW_PROJECTION_SCALE_Y = 0.12;
const SHADOW_PROJECTION_TRANSLATE_Y = 2435.2;
const SHADOW_PROJECTION_CENTER_Y = SUIFREN_CANVAS_SIZE / 2;

export function StandingGroundShadow() {
	return (
		<ellipse
			opacity={SHADOW_OPACITY}
			cx={SHADOW_CENTER.x}
			cy={SHADOW_CENTER.y}
			rx={SHADOW_RADII.x}
			ry={SHADOW_RADII.y}
		/>
	);
}

function AirborneGroundShadow({ visible }: { visible: boolean }) {
	const store = useAnimationStore();
	const ref = useRef<SVGGElement>(null);
	useEffect(() => {
		if (!ref.current || !store) {
			return;
		}
		return store.registerAirborneShadow(ref.current);
	}, [store]);

	return (
		<g transform={`translate(${SHADOW_CENTER.x} ${SHADOW_CENTER.y})`}>
			<g ref={ref}>
				{visible && <ellipse opacity={SHADOW_OPACITY} rx={SHADOW_RADII.x} ry={SHADOW_RADII.y} />}
			</g>
		</g>
	);
}

export function AnimatedGroundShadow({ visible }: { visible: boolean }) {
	const shadow = useAnimationShadow();
	if (shadow === 'airborne') {
		return <AirborneGroundShadow visible={visible} />;
	}
	if (shadow !== 'projected') {
		return visible ? <StandingGroundShadow /> : null;
	}

	// Project the transformed body's footprint onto the ground plane.
	// At rest this has the same center and radii as the standing shadow.
	return (
		<g
			transform={`translate(0 ${SHADOW_PROJECTION_TRANSLATE_Y}) scale(1 ${SHADOW_PROJECTION_SCALE_Y})`}
		>
			<AnimatedAccessory fallbackPart="body">
				<g>
					{visible && (
						<ellipse
							opacity={SHADOW_OPACITY}
							cx={SHADOW_CENTER.x}
							cy={SHADOW_PROJECTION_CENTER_Y}
							rx={SHADOW_RADII.x}
							ry={SHADOW_RADII.y / SHADOW_PROJECTION_SCALE_Y}
						/>
					)}
				</g>
			</AnimatedAccessory>
		</g>
	);
}
