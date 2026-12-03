// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { AnimationConfig } from '@sugarcasino/suifrens-display-system/animation';
import type {
	BullsharkAttributes,
	CapyAttributes,
} from '@sugarcasino/suifrens-display-system/attributes';
import type { DuelScript, DuelSide } from '@sugarcasino/suifrens-display-system/battle';
import type { SuiFrenExpression } from '@sugarcasino/suifrens-display-system/expressions';
import { clamp } from './clamp.js';

export const WANDER_MIN_SPEED = 22;
export const WANDER_MAX_SPEED = 80;
const RUN_SPEED_THRESHOLD = 42;
const SPRINT_SPEED_THRESHOLD = 68;

export type WanderPreset = 'walk' | 'run' | 'sprint';
type FighterKind = 'bullshark' | 'capy';
type FighterStatus = 'roam' | 'fight' | 'dead' | 'victory';

export type FighterSeed = {
	id: string;
	label: string;
	kind: FighterKind;
	attributes: BullsharkAttributes | CapyAttributes;
	power: number;
};

export type FighterState = FighterSeed & {
	status: FighterStatus;
	health: number;
	maxHealth: number;
	position: { x: number; y: number };
	velocity: { x: number; y: number };
	nextShiftAt: number;
	wanderPreset: WanderPreset;
	facing: 'left' | 'right';
	animationOverride?: AnimationConfig | null | undefined;
	expressionOverride?: SuiFrenExpression | undefined;
};

export const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);

export const nowMs = () => (typeof performance === 'undefined' ? Date.now() : performance.now());

export const randomVelocity = () => {
	const speed = randomBetween(WANDER_MIN_SPEED, WANDER_MAX_SPEED);
	return (Math.random() < 0.5 ? -1 : 1) * speed;
};

export const pickWanderPreset = (speed: number): WanderPreset => {
	if (speed >= SPRINT_SPEED_THRESHOLD) {
		return 'sprint';
	}
	if (speed >= RUN_SPEED_THRESHOLD) {
		return 'run';
	}
	return 'walk';
};

export const pickWanderExpression = (preset: WanderPreset, base: SuiFrenExpression) => {
	if (preset === 'sprint') {
		return 'angry';
	}
	if (preset === 'run') {
		return 'annoyed';
	}
	return base;
};

const mirrorSide = (side: DuelSide): DuelSide => (side === 'left' ? 'right' : 'left');

export const mirrorScript = (
	script: DuelScript<SuiFrenExpression>,
): DuelScript<SuiFrenExpression> => ({
	...script,
	steps: script.steps.map((step) => {
		switch (step.type) {
			case 'pose':
				return { ...step, side: mirrorSide(step.side) };
			case 'attack':
				return {
					...step,
					attacker: { ...step.attacker, side: mirrorSide(step.attacker.side) },
				};
			case 'death':
				return { ...step, side: mirrorSide(step.side) };
			case 'victory':
				return { ...step, side: mirrorSide(step.side) };
			case 'wait':
				return step;
			default:
				return step satisfies never;
		}
	}),
});

export const stripVictorySteps = <TExpression extends string>(
	script: DuelScript<TExpression>,
): DuelScript<TExpression> => ({
	...script,
	steps: script.steps.filter((step) => step.type !== 'victory'),
});

export const randomVelocityVector = (minSpeed = WANDER_MIN_SPEED) => {
	const speed = randomBetween(minSpeed, WANDER_MAX_SPEED);
	const angle = randomBetween(0, Math.PI * 2);
	return { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed };
};

export const randomRunVelocityVector = () => randomVelocityVector(RUN_SPEED_THRESHOLD);

export const separateVelocityVector = (dx: number, dy: number) => {
	const distance = Math.hypot(dx, dy);
	if (!distance) {
		return randomRunVelocityVector();
	}
	const speed = randomBetween(RUN_SPEED_THRESHOLD, WANDER_MAX_SPEED);
	return { x: (dx / distance) * speed, y: (dy / distance) * speed };
};

export function findClosestPair(candidates: ReadonlyArray<FighterState>): [number, number] {
	let bestA = 0;
	let bestB = 1;
	let bestDistanceSq = Number.POSITIVE_INFINITY;
	for (const [i, first] of candidates.entries()) {
		for (let j = i + 1; j < candidates.length; j += 1) {
			const second = candidates[j];
			if (!second) {
				continue;
			}
			const dx = first.position.x - second.position.x;
			const dy = first.position.y - second.position.y;
			const distanceSq = dx * dx + dy * dy;
			if (distanceSq < bestDistanceSq) {
				bestDistanceSq = distanceSq;
				bestA = i;
				bestB = j;
			}
		}
	}
	return [bestA, bestB];
}

/**
 * Yields roaming pairs within `distanceSq`, skipping `excludedIds`. Reads `excludedIds` lazily, so
 * once the caller excludes `first` the scan moves on to the next fighter.
 */
export function* collidingRoamPairs(
	fighters: ReadonlyArray<FighterState>,
	excludedIds: ReadonlySet<string>,
	distanceSq: number,
) {
	for (const [i, first] of fighters.entries()) {
		if (first.status !== 'roam' || excludedIds.has(first.id)) {
			continue;
		}
		for (let j = i + 1; j < fighters.length && !excludedIds.has(first.id); j += 1) {
			const second = fighters[j];
			if (!second || second.status !== 'roam' || excludedIds.has(second.id)) {
				continue;
			}
			const dx = first.position.x - second.position.x;
			const dy = first.position.y - second.position.y;
			if (dx * dx + dy * dy <= distanceSq) {
				yield { first, second, dx, dy };
			}
		}
	}
}

export const seekVelocityVector = (fighter: FighterState, roster: Array<FighterState>) => {
	let closest: FighterState | null = null;
	let closestDistanceSq = Number.POSITIVE_INFINITY;

	for (const other of roster) {
		if (other.id === fighter.id || other.status !== 'roam') {
			continue;
		}
		const dx = other.position.x - fighter.position.x;
		const dy = other.position.y - fighter.position.y;
		const distanceSq = dx * dx + dy * dy;
		if (distanceSq < closestDistanceSq) {
			closestDistanceSq = distanceSq;
			closest = other;
		}
	}

	if (!closest) {
		return randomVelocityVector();
	}

	const dx = closest.position.x - fighter.position.x;
	const dy = closest.position.y - fighter.position.y;
	const distance = Math.hypot(dx, dy);
	if (!distance) {
		return randomVelocityVector();
	}
	const speed = randomBetween(WANDER_MIN_SPEED, WANDER_MAX_SPEED);
	return { x: (dx / distance) * speed, y: (dy / distance) * speed };
};

export const buildGridPositions = (
	count: number,
	minX: number,
	maxX: number,
	minY: number,
	maxY: number,
) => {
	if (count <= 0) {
		return [];
	}
	const columns = Math.ceil(Math.sqrt(count));
	const rows = Math.ceil(count / columns);
	const width = maxX - minX;
	const height = maxY - minY;
	const xStep = columns > 1 ? width / (columns - 1) : 0;
	const yStep = rows > 1 ? height / (rows - 1) : 0;
	const positions: Array<{ x: number; y: number }> = [];

	for (let row = 0; row < rows; row += 1) {
		const rowStart = row * columns;
		const rowCount = Math.min(columns, count - rowStart);
		const rowWidth = rowCount > 1 ? xStep * (rowCount - 1) : 0;
		const rowOffset = (width - rowWidth) / 2;
		const y = rows === 1 ? (minY + maxY) / 2 : minY + row * yStep;

		for (let col = 0; col < rowCount; col += 1) {
			const x = columns === 1 ? (minX + maxX) / 2 : minX + rowOffset + col * xStep;
			positions.push({ x: clamp(x, minX, maxX), y: clamp(y, minY, maxY) });
		}
	}

	return positions;
};

export const getHitFlashTrigger = (animation?: AnimationConfig | null) => {
	if (!animation || !('preset' in animation) || animation.preset !== 'hit') {
		return null;
	}
	return animation.trigger ?? animation.preset;
};
