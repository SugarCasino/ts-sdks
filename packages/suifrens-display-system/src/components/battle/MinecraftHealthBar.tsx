// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { CSSProperties } from 'react';
import type { MinecraftHealthBarProps } from '../../types/battle.type.js';

type HeartFill = 0 | 0.5 | 1;

type Pixel = { x: number; y: number };

const DEFAULT_MAX_HEALTH = 20;
const DEFAULT_HEART_COUNT = 10;
const DEFAULT_HEART_SIZE_PX = 16;

const HEART_SHAPE = [
	'..##.##..',
	'.#######.',
	'#########',
	'#########',
	'.#######.',
	'..#####..',
	'...###...',
	'....#....',
	'.........',
] as const;

const HEART_WIDTH = HEART_SHAPE[0].length;
const HEART_HEIGHT = HEART_SHAPE.length;

function isFilled(x: number, y: number): boolean {
	return HEART_SHAPE[y]?.[x] === '#';
}

function buildHeartPixels(): { outlinePixels: Array<Pixel>; fillPixels: Array<Pixel> } {
	const shapePixels: Array<Pixel> = [];
	for (let y = 0; y < HEART_HEIGHT; y += 1) {
		for (let x = 0; x < HEART_WIDTH; x += 1) {
			if (isFilled(x, y)) {
				shapePixels.push({ x, y });
			}
		}
	}

	const outlinePixels: Array<Pixel> = [];
	const fillPixels: Array<Pixel> = [];

	for (const pixel of shapePixels) {
		const { x, y } = pixel;
		const neighbors: Array<Pixel> = [
			{ x: x + 1, y },
			{ x: x - 1, y },
			{ x, y: y + 1 },
			{ x, y: y - 1 },
		];
		const isOutline = neighbors.some(
			({ x: neighborX, y: neighborY }) =>
				neighborX < 0 ||
				neighborX >= HEART_WIDTH ||
				neighborY < 0 ||
				neighborY >= HEART_HEIGHT ||
				!isFilled(neighborX, neighborY),
		);

		if (isOutline) {
			outlinePixels.push(pixel);
		} else {
			fillPixels.push(pixel);
		}
	}

	return { outlinePixels, fillPixels };
}

const { outlinePixels, fillPixels } = buildHeartPixels();

function PixelHeart({ fill, size }: { fill: HeartFill; size: number }) {
	const style: CSSProperties = { width: size, height: size * (HEART_HEIGHT / HEART_WIDTH) };
	const emptyFill = '#374151';
	const fullFill = '#ef4444';
	const outline = '#111827';

	const threshold = HEART_WIDTH * fill;

	return (
		<svg viewBox={`0 0 ${HEART_WIDTH} ${HEART_HEIGHT}`} shapeRendering="crispEdges" style={style}>
			{outlinePixels.map(({ x, y }) => (
				<rect key={`${x}:${y}`} x={x} y={y} width="1" height="1" fill={outline} />
			))}
			{fillPixels.map(({ x, y }) => (
				<rect key={`${x}:${y}`} x={x} y={y} width="1" height="1" fill={emptyFill} />
			))}
			{fill > 0
				? fillPixels
						.filter(({ x }) => x + 0.5 <= threshold)
						.map(({ x, y }) => (
							<rect key={`${x}:${y}:filled`} x={x} y={y} width="1" height="1" fill={fullFill} />
						))
				: null}
		</svg>
	);
}

export function MinecraftHealthBar({
	health,
	maxHealth = DEFAULT_MAX_HEALTH,
	hearts = DEFAULT_HEART_COUNT,
	size = DEFAULT_HEART_SIZE_PX,
	label,
	showNumbers = false,
	style,
}: MinecraftHealthBarProps) {
	const clampedHealth = Math.max(0, Math.min(health, maxHealth));
	// Only whole hearts are drawn, so the health math uses the same whole count.
	const resolvedHearts = Math.max(0, Math.floor(hearts));
	const perHeart = resolvedHearts > 0 ? maxHealth / resolvedHearts : 0;
	const half = perHeart / 2;

	const heartStates: Array<HeartFill> = Array.from({ length: resolvedHearts }, (_, index) => {
		const remaining = clampedHealth - index * perHeart;
		if (remaining >= perHeart) {
			return 1;
		}
		if (remaining >= half) {
			return 0.5;
		}
		return 0;
	});

	const hasLabel = Boolean(label);

	return (
		<div
			style={{
				display: 'flex',
				alignItems: 'center',
				gap: 8,
				fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
				fontSize: 11,
				color: '#111827',
				...style,
			}}
		>
			{hasLabel ? (
				<span style={{ fontWeight: 700, textShadow: '0 1px 0 #ffffff99' }}>{label}</span>
			) : null}
			{resolvedHearts > 0 ? (
				<div style={{ display: 'flex', gap: 2, alignItems: 'center' }}>
					{heartStates.map((fill, index) => (
						// oxlint-disable-next-line react/no-array-index-key -- Hearts are fixed positional slots and never reorder.
						<PixelHeart key={index} fill={fill} size={size} />
					))}
				</div>
			) : null}
			{showNumbers ? (
				<span style={{ fontWeight: 700, color: '#374151' }}>
					{Math.round(clampedHealth)}/{Math.round(maxHealth)}
				</span>
			) : null}
		</div>
	);
}
