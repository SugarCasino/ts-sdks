// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0
// Adapted by Sugar from the SuiFrens Display System by Mysten Labs.

export function assertUnreachable(value: never): never {
	throw new RangeError(`ERROR! Encountered an unexpected value: ${String(value)}`);
}
