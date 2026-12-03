// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

type Pixel = { x: number; y: number };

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

export const HEART_WIDTH = HEART_SHAPE[0].length;
export const HEART_HEIGHT = HEART_SHAPE.length;

function isFilled(x: number, y: number): boolean {
	return HEART_SHAPE[y]?.[x] === '#';
}

export function buildHeartPixels(): { outlinePixels: Array<Pixel>; fillPixels: Array<Pixel> } {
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
