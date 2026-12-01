#!/usr/bin/env node
// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import manifest from '../package.json' with { type: 'json' };

const migrations = new Map(Object.entries(manifest.codemods));
const migrationNames = [...migrations.keys()].toSorted();

function runMigration(
	directory: string,
	path: string,
	options: { dry: boolean; print: boolean; 'allow-dirty': boolean },
) {
	const migration = new URL(`../${directory}/`, import.meta.url);
	const target = resolve(path);
	const stat = statSync(target);
	let args: Array<string>;
	if (stat.isDirectory()) {
		args = ['workflow', 'run', '-w', fileURLToPath(new URL('workflow.yaml', migration))];
	} else {
		const ext = extname(target);
		const languages: Record<string, string> = {
			'.ts': 'typescript',
			'.mts': 'typescript',
			'.cts': 'typescript',
			'.tsx': 'tsx',
			'.js': 'javascript',
			'.jsx': 'javascript',
			'.mjs': 'javascript',
			'.cjs': 'javascript',
		};
		const language = languages[ext];
		if (!stat.isFile() || language == null) {
			throw new Error(`Expected a JS, JSX, TS or TSX source file: ${target}`);
		}
		args = [
			'jssg',
			'run',
			fileURLToPath(new URL('transform.ts', migration)),
			'--language',
			language,
		];
	}
	args.push('--target', target, '--no-interactive');
	if (options.dry) {
		args.push('--dry-run');
	}
	if (options.print) {
		args.push('--param', 'output=source');
	}
	if (options['allow-dirty']) {
		args.push('--allow-dirty');
	}
	const cli = fileURLToPath(import.meta.resolve('codemod/codemod'));
	const result = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit' });
	if (result.error != null) {
		throw result.error;
	}
	return result.status ?? 1;
}

function main() {
	yargs(hideBin(process.argv))
		.scriptName('sugar-codemod')
		.usage('$0 <migration> <file-or-directory> [options]')
		.example('$0 --list', 'List the available migrations')
		.parserConfiguration({ 'parse-positional-numbers': false, 'boolean-negation': false })
		.strict()
		.version(false)
		.help()
		.alias('help', 'h')
		.options({
			list: { type: 'boolean', default: false, description: 'List the available migrations' },
			dry: {
				type: 'boolean',
				default: false,
				description: 'Preview the migration without writing files',
			},
			print: {
				type: 'boolean',
				default: false,
				description: 'Print the full changed source of each affected file',
			},
			'allow-dirty': {
				type: 'boolean',
				default: false,
				description: 'Allow Codemod to run in a dirty Git working tree',
			},
		})
		.command(
			'$0 [migration] [path]',
			'Run a source migration',
			(command) =>
				command
					.positional('migration', {
						type: 'string',
						choices: migrationNames,
						description: 'Migration to apply',
					})
					.positional('path', { type: 'string', description: 'File or directory to migrate' }),
			(options) => {
				if (options.list) {
					console.log(migrationNames.join('\n'));
					return;
				}
				// yargs leaves positional arguments following `--` in the remainder.
				const [name, path, ...extra] = [options.migration, options.path, ...options._].filter(
					(value) => value != null,
				);
				const directory = typeof name === 'string' ? migrations.get(name) : undefined;
				if (directory == null || typeof path !== 'string' || path === '' || extra.length > 0) {
					throw new Error(
						'Specify a migration and a target path. Run sugar-codemod --list to see the available migrations.',
					);
				}
				process.exitCode = runMigration(directory, path, options);
			},
		)
		.parseSync();
}

try {
	main();
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
