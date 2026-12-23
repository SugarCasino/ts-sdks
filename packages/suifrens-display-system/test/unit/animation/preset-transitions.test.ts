// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { AnimationController } from '../../../src/animation/animation-controller.js';
import { AnimationStore } from '../../../src/animation/animation-store.js';
import { BATTLE_ROYALE_PRESETS } from '../../../src/animation/presets/battle-royale.js';
import { CORE_PRESET_SEQUENCES } from '../../../src/animation/presets/core.js';
import { SOCIAL_PRESETS } from '../../../src/animation/presets/social.js';
import { composePartTransform } from '../../../src/helpers/animation/compose-part-transform.js';
import { PART_BASE_TRANSFORMS } from '../../../src/helpers/animation/parts.js';
import { interpolateSequencePoses } from '../../../src/helpers/animation/pose-interpolation.js';
import type { AnimationPart, PartPose } from '../../../src/types/animation.type.js';

const presets = { ...CORE_PRESET_SEQUENCES, ...SOCIAL_PRESETS, ...BATTLE_ROYALE_PRESETS };
const parts = [
	'body',
	'head',
	'leftArm',
	'rightArm',
	'leftLeg',
	'rightLeg',
	'tail',
	'fin',
] as const;
const oneShots = new Set([
	'sit',
	'stand',
	'waveRightHeld',
	'doubleWaveHeld',
	'slide',
	'knockdown',
	'revive',
	'death',
	'death2',
	'death3',
]);

function transforms(poses: Map<AnimationPart, PartPose>) {
	return parts.map((part) =>
		composePartTransform({ part, baseTransform: PART_BASE_TRANSFORMS[part], poses }),
	);
}
class PoseStore extends AnimationStore {
	current = new Map<AnimationPart, PartPose>();
	override setPoses(poses: Map<AnimationPart, PartPose>) {
		super.setPoses(poses);
		this.current = poses;
	}
	override clear() {
		super.clear();
		this.current = new Map();
	}
}

const transitions = Object.entries(presets).map(([name, source]) => ({
	name,
	source,
	interruptAt: source.duration * (oneShots.has(name) ? 1 : 0.43),
	destinations: Object.values(presets).filter((sequence) => sequence !== source),
}));

describe('preset transitions', () => {
	it.each(Object.entries(presets))('keeps a continuous timeline through %s', (name, sequence) => {
		for (const { keyframes } of sequence.tracks) {
			expect(keyframes[0]!.at).toBe(0);
			expect(keyframes.at(-1)!.at).toBe(sequence.duration);
			expect(keyframes.slice(1).every(({ at }, i) => at > keyframes[i]!.at)).toBe(true);
		}
		const first = transforms(interpolateSequencePoses({ sequence, time: 0 }));
		const last = transforms(interpolateSequencePoses({ sequence, time: sequence.duration }));
		expect(last.some((matrix, i) => matrix !== first[i])).toBe(oneShots.has(name));
	});
	it.each([
		['slide', 'crouch'],
		['knockdown', 'revive'],
		['sit', 'stand'],
		['stand', 'idle'],
		['revive', 'idle'],
	] as const)('matches all joints from %s to %s', (from, to) => {
		const source = presets[from];
		expect(
			transforms(interpolateSequencePoses({ sequence: source, time: source.duration })),
		).toEqual(transforms(interpolateSequencePoses({ sequence: presets[to], time: 0 })));
	});
	it.each(transitions)(
		'blends out of $name into every other preset without a reset or residual pose',
		({ source, interruptAt, destinations }) => {
			const store = new PoseStore();
			const player = new AnimationController(store);
			for (const sequence of destinations) {
				player.stop();
				player.applyConfig({ sequence: source, holdOnComplete: true });
				player.update(interruptAt);
				const before = transforms(store.current);
				player.applyConfig({ sequence, transitionMs: 100 });
				expect(transforms(store.current)).toEqual(before);
				player.update(100);
				expect(transforms(store.current)).toEqual(
					transforms(interpolateSequencePoses({ sequence, time: 100 })),
				);
			}
		},
	);
});
