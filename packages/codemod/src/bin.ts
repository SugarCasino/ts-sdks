#!/usr/bin/env node
// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { spawnSync } from 'node:child_process';
import { readdirSync, realpathSync, statSync } from 'node:fs';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import yargs from 'yargs';
import { hideBin, Parser } from 'yargs/helpers';
import manifest from '../package.json' with { type: 'json' };

const migrations = Object.entries(manifest.codemods).toSorted(([a], [b]) => a.localeCompare(b));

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

// Keep in sync with the `exclude` lists in migrations/*/*/workflow.yaml.
const excludedDirectories = new Set(['.git', 'node_modules', 'dist', 'build', 'coverage', '.next']);

/** Lists symlinked sources or directories under the target that resolve outside it. */
function externalLinks(root: string) {
	const realRoot = realpathSync(root);
	const found: Array<string> = [];
	const visit = (directory: string) => {
		for (const entry of readdirSync(directory, { withFileTypes: true })) {
			const path = join(directory, entry.name);
			if (entry.isDirectory()) {
				if (!excludedDirectories.has(entry.name)) {
					visit(path);
				}
				continue;
			}
			if (!entry.isSymbolicLink() || excludedDirectories.has(entry.name)) {
				continue;
			}
			let real: string;
			try {
				real = realpathSync(path);
			} catch {
				continue;
			}
			const inside = relative(realRoot, real);
			const escapes = inside.startsWith('..') || isAbsolute(inside);
			if (escapes && (languages[extname(entry.name)] != null || statSync(real).isDirectory())) {
				found.push(relative(root, path));
			}
		}
	};
	visit(root);
	return found;
}

/** Stops repository configuration such as `core.fsmonitor` from running commands during Git checks. */
function engineEnvironment() {
	const env: NodeJS.ProcessEnv = { ...process.env, DISABLE_ANALYTICS: '1' };
	const index = Math.trunc(Number(env['GIT_CONFIG_COUNT'] ?? '0')) || 0;
	env[`GIT_CONFIG_KEY_${index}`] = 'core.fsmonitor';
	env[`GIT_CONFIG_VALUE_${index}`] = 'false';
	env['GIT_CONFIG_COUNT'] = String(index + 1);
	return env;
}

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
		const links = externalLinks(target);
		if (links.length > 0) {
			throw new Error(
				`Refusing to migrate symlinks that point outside ${target}:\n${links.join('\n')}\nRemove them or migrate their targets directly.`,
			);
		}
		args = ['workflow', 'run', '-w', fileURLToPath(new URL('workflow.yaml', migration))];
	} else {
		const ext = extname(target);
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
	args.push('--target', target, '--no-interactive', '--disable-analytics');
	if (options.dry) {
		args.push('--dry-run');
	}
	if (options.print) {
		args.push('--param', 'output=source');
	}
	// A dry run writes nothing, so it skips the Git working tree check.
	if (options['allow-dirty'] || options.dry) {
		args.push('--allow-dirty');
	}
	const cli = fileURLToPath(import.meta.resolve('codemod/codemod'));
	const result = spawnSync(process.execPath, [cli, ...args], {
		stdio: 'inherit',
		env: engineEnvironment(),
	});
	if (result.error != null) {
		throw result.error;
	}
	return result.status ?? 1;
}

function commandArgs(args: Array<string>) {
	const separator = args.indexOf('--');
	if (separator === -1) {
		return args;
	}
	// yargs binds required positionals before processing the remainder after `--`.
	// Resolve literal paths so yargs cannot consume them as flags or boolean option values.
	const operands = args
		.slice(separator + 1)
		.map((arg) => (arg && !Object.hasOwn(manifest.codemods, arg) ? resolve(arg) : arg));
	return [...args.slice(0, separator), ...operands];
}

function main() {
	const args = commandArgs(hideBin(process.argv));
	const configuration = { 'parse-positional-numbers': false, 'boolean-negation': false };
	const cli = yargs(args)
		.scriptName('sugar-codemod')
		.usage('$0 <migration> <file-or-directory> [options]')
		.example('$0 --list', 'List the available migrations')
		.parserConfiguration(configuration)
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
		});
	// Listing also works alongside a migration name, without requiring its target.
	if (Parser(args, { boolean: ['list'], configuration })['list'] === true) {
		const names = migrations.map(([name]) => name);
		cli
			.command(
				'$0 [migration] [path]',
				false,
				(command) => command.positional('migration', { type: 'string', choices: names }),
				() => {
					console.log(names.join('\n'));
				},
			)
			.parseSync();
		return;
	}
	for (const [name, directory] of migrations) {
		cli.command(
			`${name} <path>`,
			`Run the ${name} migration`,
			(command) =>
				command
					.positional('path', {
						type: 'string',
						demandOption: true,
						description: 'File or directory to migrate',
					})
					.check(({ path }) => path !== '' || 'Specify a non-empty target path.'),
			(options) => {
				process.exitCode = runMigration(directory, options.path, options);
			},
		);
	}
	cli
		.demandCommand(
			1,
			'Specify a migration. Run sugar-codemod --list to see the available migrations.',
		)
		.parseSync();
}

try {
	main();
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
