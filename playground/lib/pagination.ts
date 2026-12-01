// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export function getContinuationCursor(
	cursor: string | null | undefined,
	seenCursors: ReadonlySet<string>,
): string | null {
	if (cursor == null || cursor === '' || seenCursors.has(cursor)) {
		return null;
	}
	return cursor;
}
