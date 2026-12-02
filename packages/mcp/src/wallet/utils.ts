// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

/** Largest delay `setTimeout` honors; larger values fire after 1 ms. */
export const MAX_TIMEOUT_MS: number = 2_147_483_647;

export function resolvePositiveInteger({
	value,
	name,
	defaultValue,
	max,
}: {
	value: number | string | undefined;
	name: string;
	defaultValue: number;
	max?: number | undefined;
}): number {
	if (value == null || value === '') {
		return defaultValue;
	}
	const parsed = typeof value === 'number' ? value : Number(value);
	if (!Number.isInteger(parsed) || parsed <= 0) {
		throw new RangeError(`${name} must be a positive integer.`);
	}
	if (max != null && parsed > max) {
		throw new RangeError(`${name} must be at most ${max}.`);
	}
	return parsed;
}
