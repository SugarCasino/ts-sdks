#!/usr/bin/env node
// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import manifest from '../package.json' with { type: 'json' };

const migrations = new Map(Object.entries(manifest.codemods));
const help = `Usage: sugar-codemod <transform> <file-or-directory> [--dry] [--print] [--allow-dirty]
       sugar-codemod --list

--dry          Preview the migration without writing files.
--print        Print the full changed source of each affected file.
--allow-dirty  Allow Codemod to run in a dirty Git working tree.`;

function main() {
	const { values, positionals } = parseArgs({
		allowPositionals: true,
		options: {
			help: { type: 'boolean', default: false, short: 'h' },
			list: { type: 'boolean', default: false },
			dry: { type: 'boolean', default: false },
			print: { type: 'boolean', default: false },
			'allow-dirty': { type: 'boolean', default: false },
		},
	});
	if (values.help || values.list) {
		console.log(values.help ? help : [...migrations.keys()].toSorted().join('\n'));
		return 0;
	}
	const [name, path] = positionals;
	const directory = name == null ? undefined : migrations.get(name);
	if (directory == null || path == null || path === '' || positionals.length !== 2) {
		throw new Error(`Expected a listed migration and a target path.\n${help}`);
	}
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
	if (values.dry) {
		args.push('--dry-run');
	}
	if (values.print) {
		args.push('--param', 'output=source');
	}
	if (values['allow-dirty']) {
		args.push('--allow-dirty');
	}
	const cli = fileURLToPath(import.meta.resolve('codemod/codemod'));
	const result = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit' });
	if (result.error != null) {
		throw result.error;
	}
	return result.status ?? 1;
}

try {
	process.exitCode = main();
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
