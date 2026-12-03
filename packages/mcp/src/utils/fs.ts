// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

/** Whether a file-system error says the path does not exist. */
export function isMissingFileError(error: unknown): boolean {
	return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}
