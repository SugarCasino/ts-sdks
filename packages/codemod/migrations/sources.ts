// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

/**
 * The source file extensions the migrations rewrite. The engine picks the parser from the
 * extension.
 */
export const EXTENSIONS = ['.ts', '.mts', '.cts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];

/** The files a migration workflow visits in a directory. */
export const SOURCES = {
	include: EXTENSIONS.map((extension) => `**/*${extension}`),
	exclude: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/coverage/**', '**/.next/**'],
};

/**
 * Selects one file directly in the target, matched literally, or every source file under it when
 * `file` is missing.
 */
export function selectSources(file: string | undefined) {
	return file == null ? SOURCES : { include: file.replaceAll(/[\\*?[\]{}()!]/gu, '\\$&') };
}
