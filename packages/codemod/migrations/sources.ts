// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

/** The parser for each source file extension the migrations rewrite. */
export const LANGUAGES: Record<string, string> = {
	'.ts': 'typescript',
	'.mts': 'typescript',
	'.cts': 'typescript',
	'.tsx': 'tsx',
	'.js': 'javascript',
	'.jsx': 'javascript',
	'.mjs': 'javascript',
	'.cjs': 'javascript',
};

/** The files a migration workflow visits in a directory. */
export const SOURCES = {
	include: Object.keys(LANGUAGES).map((extension) => `**/*${extension}`),
	exclude: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/coverage/**', '**/.next/**'],
};

/**
 * Selects one file directly in the target, matched literally, or every source file under it when
 * `file` is missing.
 */
export function selectSources(file: string | undefined) {
	return file == null ? SOURCES : { include: file.replaceAll(/[\\*?[\]{}()!]/gu, '\\$&') };
}
