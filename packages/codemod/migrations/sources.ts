// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

export const EXTENSIONS = ['.ts', '.mts', '.cts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];

export const SOURCES = {
	include: EXTENSIONS.map((extension) => `**/*${extension}`),
	exclude: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/coverage/**', '**/.next/**'],
};

/** Matches `file` literally, or every source file when it is missing. */
export function selectSources(file: string | undefined) {
	return file == null ? SOURCES : { include: file.replaceAll(/[\\*?[\]{}()!]/gu, '\\$&') };
}
