#!/usr/bin/env node
// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { spawnSync } from 'node:child_process';
import { lstatSync, statSync } from 'node:fs';
import { basename, dirname, extname, resolve } from 'node:path';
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

/** Stops repository configuration such as `core.fsmonitor` from running commands during Git checks. */
function engineEnvironment() {
	const env: NodeJS.ProcessEnv = { ...process.env, DISABLE_ANALYTICS: '1' };
	const index = Math.trunc(Number(env['GIT_CONFIG_COUNT'] ?? '0')) || 0;
	env[`GIT_CONFIG_KEY_${index}`] = 'core.fsmonitor';
	env[`GIT_CONFIG_VALUE_${index}`] = 'false';
	env['GIT_CONFIG_COUNT'] = String(index + 1);
	return env;
}

/** Rejects a file that Git does not track or that has uncommitted changes. */
function assertCleanFile(target: string) {
	const status = spawnSync(
		'git',
		['--literal-pathspecs', 'status', '--porcelain', '--ignored', '--', basename(target)],
		{
			cwd: dirname(target),
			encoding: 'utf8',
			env: engineEnvironment(),
		},
	);
	if (status.error != null || status.status !== 0 || status.stdout !== '') {
		throw new Error(
			`${target} is untracked, ignored, modified or outside a Git repository. Commit it first or pass --allow-dirty.`,
		);
	}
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
	// A dry run writes nothing, so it skips the Git working tree check.
	let allowDirty = options['allow-dirty'] || options.dry;
	if (stat.isDirectory()) {
		args = ['workflow', 'run', '-w', fileURLToPath(new URL('workflow.yaml', migration))];
	} else {
		const ext = extname(target);
		const language = languages[ext];
		if (!stat.isFile() || language == null) {
			throw new Error(`Expected a JS, JSX, TS or TSX source file: ${target}`);
		}
		// The engine writes through a symbolic link, which could change a file outside the checked repository.
		if (lstatSync(target).isSymbolicLink()) {
			throw new Error(`${target} is a symbolic link. Pass the file it points to instead.`);
		}
		args = [
			'jssg',
			'run',
			fileURLToPath(new URL('transform.ts', migration)),
			'--language',
			language,
		];
		if (!allowDirty) {
			// The engine's Git check always rejects a file target, so check the file here instead.
			assertCleanFile(target);
			allowDirty = true;
		}
	}
	args.push('--target', target, '--no-interactive');
	if (options.dry) {
		args.push('--dry-run');
	}
	if (options.print) {
		args.push('--param', 'output=source');
	}
	if (allowDirty) {
		args.push('--allow-dirty');
	}
	const cli = fileURLToPath(new URL('codemod', import.meta.resolve('codemod/package.json')));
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
