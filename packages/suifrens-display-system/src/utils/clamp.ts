// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), max);
}
