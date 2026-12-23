// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { CORE_PRESET_SEQUENCES } from '../../../src/animation/presets/core.js';
import { getPresetSequence } from '../../../src/animation/presets/index.js';
import { loadDeferredPresetSequence } from '../../../src/animation/presets/resolver.js';
import { SOCIAL_PRESETS } from '../../../src/animation/presets/social.js';
import { interpolateSequencePoses } from '../../../src/helpers/animation/pose-interpolation.js';

function isSocialPreset(name: string): name is keyof typeof SOCIAL_PRESETS {
	return name in SOCIAL_PRESETS;
}

describe('shared social presets', () => {
	it.each(Object.keys(SOCIAL_PRESETS).filter((name) => isSocialPreset(name)))(
		'resolves %s for lookups and playback',
		async (name) => {
			expect(getPresetSequence(name)).toBe(SOCIAL_PRESETS[name]);
			// The deferred import may run in a different module instance from the test.
			expect(await loadDeferredPresetSequence(name)).toEqual(SOCIAL_PRESETS[name]);
		},
	);

	it.each([
		['wave', 'leftArm', 1],
		['waveRight', 'rightArm', -1],
		['waveRightHeld', 'rightArm', -1],
		['doubleWave', 'leftArm', 1],
		['doubleWave', 'rightArm', -1],
		['doubleWaveHeld', 'leftArm', 1],
		['doubleWaveHeld', 'rightArm', -1],
		['salute', 'leftArm', 1],
		['fistPump', 'rightArm', -1],
	] as const)('turns the visible hand outward for %s (%s)', (name, part, direction) => {
		const sequence = SOCIAL_PRESETS[name];
		const start = interpolateSequencePoses({ sequence, time: 0 }).get(part);
		const lifted = interpolateSequencePoses({ sequence, time: 0.39 * sequence.duration }).get(part);
		expect(start?.rotate).toBe(0);
		expect(start?.armRoll).not.toBe(true);
		expect(lifted?.armRoll).toBe(true);
		expect(lifted!.rotate! * direction).toBeGreaterThan(30);
		expect(lifted?.translate).toBeUndefined();
	});

	it.each([
		['wave', 'leftArm'],
		['waveRight', 'rightArm'],
		['doubleWave', 'leftArm'],
		['doubleWave', 'rightArm'],
	] as const)('restores the original arm orientation after %s (%s)', (name, part) => {
		const sequence = SOCIAL_PRESETS[name];
		expect(interpolateSequencePoses({ sequence, time: sequence.duration }).get(part)).toEqual({
			rotate: 0,
		});
	});

	it('keeps the hands turned in the held waves', () => {
		const { doubleWaveHeld, waveRightHeld } = SOCIAL_PRESETS;
		const held = interpolateSequencePoses({
			sequence: doubleWaveHeld,
			time: doubleWaveHeld.duration,
		});
		expect(held.get('leftArm')).toEqual({ rotate: 60, armRoll: true });
		expect(held.get('rightArm')).toEqual({ rotate: -48, armRoll: true });
		expect(
			interpolateSequencePoses({ sequence: waveRightHeld, time: waveRightHeld.duration }).get(
				'rightArm',
			),
		).toEqual({ rotate: -48, armRoll: true });
	});

	it('keeps the right shoulder planted and gestures away from the torso during celebrate', () => {
		const celebrate = getPresetSequence('celebrate');
		const peak = interpolateSequencePoses({ sequence: celebrate, time: celebrate.duration * 0.3 });
		expect(peak.get('rightArm')).toMatchObject({ armRoll: true });
		expect(peak.get('rightArm')!.rotate).toBeLessThan(-45);
		for (const frame of celebrate.tracks.find(({ part }) => part === 'rightArm')!.keyframes) {
			expect(frame.pose.scale).toBeUndefined();
			expect(frame.pose.translate).toBeUndefined();
		}
	});

	it('retains the native seated pose throughout a relaxed hold before rising', () => {
		const relaxed = getPresetSequence('sitRelaxed');
		const sit = getPresetSequence('sit');
		const stand = getPresetSequence('stand');
		const riseAt = relaxed.duration - stand.duration;
		const seated = interpolateSequencePoses({ sequence: sit, time: sit.duration });
		expect(interpolateSequencePoses({ sequence: stand, time: 0 })).toEqual(seated);
		expect(interpolateSequencePoses({ sequence: stand, time: stand.duration })).toEqual(
			interpolateSequencePoses({ sequence: sit, time: 0 }),
		);
		expect(relaxed.duration).toBe(4200);
		expect(interpolateSequencePoses({ sequence: relaxed, time: sit.duration })).toEqual(seated);
		expect(interpolateSequencePoses({ sequence: relaxed, time: 2500 })).toEqual(seated);
		expect(interpolateSequencePoses({ sequence: relaxed, time: riseAt })).toEqual(seated);
		expect(interpolateSequencePoses({ sequence: relaxed, time: relaxed.duration })).toEqual(
			interpolateSequencePoses({ sequence: stand, time: stand.duration }),
		);
	});
});

describe('core motion continuity', () => {
	it.each(['jump', 'celebrate', 'jackpot'] as const)(
		'loads and lands on both feet during %s',
		(name) => {
			const sequence = CORE_PRESET_SEQUENCES[name];
			expect(sequence.shadow).toBe('airborne');
			const body = sequence.tracks.find(({ part }) => part === 'body')!;
			expect(body.keyframes[1]!.pose.translate!.y).toBeGreaterThan(0);
			expect(body.keyframes.at(-2)!.pose.translate!.y).toBeGreaterThan(0);
			for (const { at, pose } of body.keyframes.filter((frame) => frame.pose.translate!.y >= 0)) {
				const height = pose.translate!.y;
				const poses = interpolateSequencePoses({ sequence, time: at });

				for (const leg of ['leftLeg', 'rightLeg'] as const) {
					expect(height + poses.get(leg)!.translate!.y).toBeCloseTo(0);
				}
			}
		},
	);

	it.each([
		['leftLeg', 0, -17],
		['rightLeg', 245, 17],
		['rightLeg', 490, 17],
		['leftLeg', 735, -17],
	] as const)('keeps the supporting %s fixed during the shuffle at %d ms', (leg, start, x) => {
		const { goalkeeperCrab } = CORE_PRESET_SEQUENCES;
		for (let t = start; t <= start + 245; t += 5) {
			const poses = interpolateSequencePoses({ sequence: goalkeeperCrab, time: t });
			const body = poses.get('body')!.translate!;
			const foot = poses.get(leg)!.translate!;
			expect(body.x + foot.x).toBeCloseTo(x);
			expect(body.y + foot.y).toBeCloseTo(0);
		}
	});

	it('keeps the soles planted while breathing', () => {
		const { idle } = CORE_PRESET_SEQUENCES;
		for (let t = 0; t <= idle.duration; t += 20) {
			const poses = interpolateSequencePoses({ sequence: idle, time: t });
			for (const part of ['leftLeg', 'rightLeg'] as const) {
				expect(poses.get('body')!.translate!.y + poses.get(part)!.translate!.y).toBeCloseTo(0);
			}
		}
	});
});
