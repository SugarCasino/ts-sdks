// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Matrix } from '../types/animation.type.js';

type Point = { x: number; y: number };

const TRAILING_DECIMAL_ZEROS_PATTERN: RegExp = /\.?0+$/u;
const PRECISION = 6;

const MATRIX_COEFFICIENT_PATTERN: RegExp = /\s*(-?\d*\.?\d+(?:e[-+]?\d+)?)\s*/u;

const MATRIX_TRANSFORM_PATTERN: RegExp = new RegExp(
	String.raw`matrix\(${Array.from({ length: 6 }, () => MATRIX_COEFFICIENT_PATTERN.source).join(',')}\)`,
	'u',
);

export const IDENTITY_MATRIX: Matrix = [1, 0, 0, 1, 0, 0];

export function multiplyMatrix(a: Matrix, b: Matrix): Matrix {
	return [
		a[0] * b[0] + a[2] * b[1],
		a[1] * b[0] + a[3] * b[1],
		a[0] * b[2] + a[2] * b[3],
		a[1] * b[2] + a[3] * b[3],
		a[0] * b[4] + a[2] * b[5] + a[4],
		a[1] * b[4] + a[3] * b[5] + a[5],
	];
}

export function parseMatrix(transform: string | undefined | null): Matrix | null {
	if (transform == null || transform === '') {
		return null;
	}
	const match = transform.match(MATRIX_TRANSFORM_PATTERN);
	if (!match) {
		return null;
	}
	const [, a, b, c, d, e, f] = match;
	return [Number(a), Number(b), Number(c), Number(d), Number(e), Number(f)];
}

function formatNumber(value: number): string {
	const fixed = value.toFixed(PRECISION);
	return fixed.replace(TRAILING_DECIMAL_ZEROS_PATTERN, '');
}

export function matrixToString(matrix: Matrix): string {
	return `matrix(${formatNumber(matrix[0])}, ${formatNumber(matrix[1])}, ${formatNumber(matrix[2])}, ${formatNumber(matrix[3])}, ${formatNumber(matrix[4])}, ${formatNumber(matrix[5])})`;
}

// CSS decomposes reflected matrices onto different scale axes around a quarter
// turn. Keep reflection as a separate, stable transform so interpolation cannot
// collapse a limb when a rounded endpoint becomes exactly vertical.
export function matrixToAnimationTransform(matrix: Matrix): string {
	const reflected = matrix[0] * matrix[3] - matrix[1] * matrix[2] < 0;
	const sign = reflected ? -1 : 1;
	const rotation: Matrix = [
		matrix[0] * sign,
		matrix[1] * sign,
		matrix[2],
		matrix[3],
		matrix[4],
		matrix[5],
	];
	return `${matrixToString(rotation)} scale(${sign}, 1)`;
}

export function translateMatrix({ x, y }: Point): Matrix {
	return [1, 0, 0, 1, x, y];
}

/** Applies `transform` around `pivot` instead of the origin. */
function aroundPivot({ transform, pivot }: { transform: Matrix; pivot: Point }): Matrix {
	return multiplyMatrix(
		translateMatrix(pivot),
		multiplyMatrix(transform, translateMatrix({ x: -pivot.x, y: -pivot.y })),
	);
}

export function rotateMatrix({ degrees, pivot }: { degrees: number; pivot: Point }): Matrix {
	const angle = (degrees * Math.PI) / 180;
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	return aroundPivot({ transform: [cos, sin, -sin, cos, 0, 0], pivot });
}

export function scaleMatrix({ x, y, pivot }: Point & { pivot: Point }): Matrix {
	return aroundPivot({ transform: [x, 0, 0, y, 0, 0], pivot });
}
