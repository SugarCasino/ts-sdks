#!/usr/bin/env node
// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const transform = 'sui-2-to-3';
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
		console.log(values.help ? help : transform);
		return 0;
	}
	const [name, path] = positionals;
	if (name !== transform || path == null || path === '' || positionals.length !== 2) {
		throw new Error(`Expected "${transform}" and a target path.\n${help}`);
	}
	const target = resolve(path);
	const stat = statSync(target);
	let args: Array<string>;
	if (stat.isDirectory()) {
		args = ['workflow', 'run', '-w', fileURLToPath(new URL('../workflow.yaml', import.meta.url))];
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
			fileURLToPath(new URL('../scripts/codemod.ts', import.meta.url)),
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
