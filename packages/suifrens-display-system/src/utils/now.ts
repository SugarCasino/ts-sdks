// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

/** Monotonic clock in milliseconds, with a wall-clock fallback where `performance` is missing. */
export function nowMs(): number {
	return typeof performance === 'undefined' ? Date.now() : performance.now();
}
