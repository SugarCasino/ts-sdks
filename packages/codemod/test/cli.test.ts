// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { execFileSync, spawnSync } from 'node:child_process';
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it as itBase } from 'vitest';
import manifest from '../package.json' with { type: 'json' };

const cli = fileURLToPath(new URL('../src/bin.ts', import.meta.url));
const fixtures = fileURLToPath(new URL('../tests/fixtures', import.meta.url));
const migrations = Object.entries(manifest.codemods);

const it = itBase.extend('directory', ({ task }, { onCleanup }) => {
	const directory = mkdtempSync(join(tmpdir(), `sui-codemod-${task.id}-`));
	onCleanup(() => {
		rmSync(directory, { recursive: true, force: true });
	});
	return directory;
});

function run(...args: Array<string>) {
	return spawnSync(process.execPath, args, {
		encoding: 'utf8',
		env: { ...process.env, DISABLE_ANALYTICS: '1' },
	});
}

describe('codemod CLI', () => {
	it.each(migrations)('matches the JSSG fixtures for %s', (id, directory) => {
		const transform = fileURLToPath(new URL(`../${directory}/transform.ts`, import.meta.url));
		const engine = fileURLToPath(new URL('codemod', import.meta.resolve('codemod/package.json')));
		const report = execFileSync(
			process.execPath,
			[
				engine,
				'jssg',
				'test',
				'--callback',
				'-l',
				'tsx',
				transform,
				join(fixtures, id),
				'--disable-analytics',
			],
			{ encoding: 'utf8' },
		);
		expect(report).toContain('test result: ok');
	});

	it('previews a migration with the packed npm binary', ({ directory }) => {
		const archive = join(directory, 'codemod.tgz');
		execFileSync('pnpm', ['pack', '--out', archive]);
		execFileSync('tar', ['-xzf', archive, '-C', directory]);
		const modules = join(directory, 'node_modules');
		mkdirSync(modules);
		for (const name of Object.keys(manifest.dependencies)) {
			symlinkSync(new URL(`../node_modules/${name}`, import.meta.url), join(modules, name), 'dir');
		}
		const file = join(directory, 'example.ts');
		const input = "import { Commands } from '@mysten/sui/transactions';";
		writeFileSync(file, input);
		const binary = join(directory, 'package', manifest.bin['sugar-codemod']);
		const result = run(binary, 'sui-1-to-2', file, '--dry', '--print', '--allow-dirty');
		expect(result.status).toBe(0);
		expect(result.stdout + result.stderr).toContain('TransactionCommands as Commands');
		expect(readFileSync(file, 'utf8')).toBe(input);
	});

	it('lists both Sui migrations and rejects an unknown transform', () => {
		const names = ['sui-1-to-2', 'sui-2-to-3'];
		for (const args of [['--list'], ['sui-1-to-2', '--list'], ['--list', 'sui-2-to-3', '.']]) {
			const result = run(cli, ...args);
			expect(result.status).toBe(0);
			expect(result.stdout.trim().split('\n')).toEqual(names);
		}
		expect(run(cli, 'other', '.').status).toBe(1);
	});

	it('requires an explicit migration even when given a target path', () => {
		const empty = run(cli);
		expect(empty.status).toBe(1);
		expect(empty.stderr).toContain('--list');
		expect(run(cli, fixtures).status).toBe(1);
	});

	it.each([
		{ args: ['sui-1-to-2'], error: 'Not enough non-option arguments' },
		{ args: ['sui-2-to-3', ''], error: 'non-empty target path' },
		{ args: ['sui-1-to-2', 'target.ts', 'extra'], error: 'Unknown argument' },
		{ args: ['sui-2-to-3', 'target.ts', '--', '--print'], error: 'Unknown argument' },
	])('rejects invalid operands $args', ({ args, error }) => {
		const result = run(cli, ...args);
		expect(result.status).toBe(1);
		expect(result.stderr).toContain(error);
	});

	it('requests a workflow name when the native runner opens the package without one', ({
		directory,
	}) => {
		const file = join(directory, 'example.tsx');
		const input = readFileSync(join(fixtures, 'sui-2-to-3', 'mixed', 'input.tsx'), 'utf8');
		writeFileSync(file, input);
		const engine = fileURLToPath(new URL('codemod', import.meta.resolve('codemod/package.json')));
		const pkg = fileURLToPath(new URL('../', import.meta.url));
		const result = run(
			engine,
			'workflow',
			'run',
			'-w',
			pkg,
			'-t',
			directory,
			'--no-interactive',
			'--allow-dirty',
			'--disable-analytics',
		);
		expect(result.status).toBe(1);
		expect(result.stdout + result.stderr).toContain('--workflow-name <migration>');
		expect(readFileSync(file, 'utf8')).toBe(input);
	});

	it('shows help without a target and rejects misspelled migration flags', () => {
		const help = run(cli, '-h');
		expect(help.status).toBe(0);
		expect(help.stdout).toContain('--allow-dirty');
		const invalid = run(cli, 'sui-1-to-2', '.', '--dray');
		expect(invalid.status).toBe(1);
		expect(invalid.stderr).toContain('dray');
	});

	it('previews a named migration across a directory and skips build output', ({ directory }) => {
		mkdirSync(join(directory, 'dist'));
		const declaration = "import { Commands } from '@mysten/sui/transactions';";
		const files = {
			'plain.js': 'export const commands = Commands;',
			'typed.ts': 'export const typed: typeof Commands = Commands;',
			'view.tsx': 'export const view = <Widget commands={Commands} />;',
			'dist/generated.js': 'export const generated = Commands;',
		};
		for (const [file, body] of Object.entries(files)) {
			writeFileSync(join(directory, file), `${declaration}\n${body}\n`);
		}
		const preview = run(cli, 'sui-1-to-2', directory, '--dry', '--print', '--allow-dirty');
		const output = preview.stdout + preview.stderr;
		expect(preview.status).toBe(0);
		expect(output).toContain('import { TransactionCommands as Commands }');
		expect(output).toContain(files['plain.js']);
		expect(output).toContain(files['typed.ts']);
		expect(output).toContain(files['view.tsx']);
		expect(output).not.toContain(files['dist/generated.js']);
		for (const [file, body] of Object.entries(files)) {
			expect(readFileSync(join(directory, file), 'utf8')).toBe(`${declaration}\n${body}\n`);
		}
	});

	it('leaves symlink targets outside a directory unchanged', ({ directory }) => {
		const project = join(directory, 'project');
		const outside = join(directory, 'outside');
		mkdirSync(project);
		mkdirSync(outside);
		const input = "import { Commands } from '@mysten/sui/transactions';";
		writeFileSync(join(outside, 'victim.ts'), input);
		writeFileSync(join(project, 'own.ts'), input);
		symlinkSync(join(outside, 'victim.ts'), join(project, 'link.ts'));
		symlinkSync(outside, join(project, 'linked'), 'dir');
		// Codemod is pinned because this relies on the engine not following symlinks.
		const result = run(cli, 'sui-1-to-2', project, '--allow-dirty');
		expect(result.status).toBe(0);
		expect(readFileSync(join(project, 'own.ts'), 'utf8')).toContain(
			'TransactionCommands as Commands',
		);
		expect(readFileSync(join(outside, 'victim.ts'), 'utf8')).toBe(input);
	});

	it('applies to a clean committed file and refuses a modified one', ({ directory }) => {
		const file = join(directory, 'example.ts');
		const input = "import { Commands } from '@mysten/sui/transactions';\n";
		writeFileSync(file, input);
		const git = (...args: Array<string>) =>
			execFileSync('git', [
				'-C',
				directory,
				'-c',
				'user.name=t',
				'-c',
				'user.email=t@example.invalid',
				'-c',
				'commit.gpgsign=false',
				...args,
			]);
		git('init', '-q');
		git('add', '.');
		git('commit', '-qm', 'init');
		const clean = run(cli, 'sui-1-to-2', file);
		expect(clean.status).toBe(0);
		expect(readFileSync(file, 'utf8')).toContain('TransactionCommands as Commands');
		const modified = readFileSync(file, 'utf8');
		const refused = run(cli, 'sui-1-to-2', file);
		expect(refused.status).toBe(1);
		expect(refused.stderr).toContain('--allow-dirty');
		expect(readFileSync(file, 'utf8')).toBe(modified);
	});

	it('refuses an untracked file whose name looks like Git pathspec magic', ({ directory }) => {
		const git = (...args: Array<string>) =>
			execFileSync('git', [
				'-C',
				directory,
				'-c',
				'user.name=t',
				'-c',
				'user.email=t@example.invalid',
				'-c',
				'commit.gpgsign=false',
				...args,
			]);
		writeFileSync(join(directory, 'tracked.ts'), 'export {};\n');
		git('init', '-q');
		git('add', '.');
		git('commit', '-qm', 'init');
		const file = join(directory, ':(top)example.ts');
		const input = "import { Commands } from '@mysten/sui/transactions';\n";
		writeFileSync(file, input);
		const refused = run(cli, 'sui-1-to-2', file);
		expect(refused.status).toBe(1);
		expect(refused.stderr).toContain('--allow-dirty');
		expect(readFileSync(file, 'utf8')).toBe(input);
	});

	it('refuses a single-file target that is a symbolic link', ({ directory }) => {
		const outside = join(directory, 'outside.ts');
		const input = "import { Commands } from '@mysten/sui/transactions';\n";
		writeFileSync(outside, input);
		const link = join(directory, 'link.ts');
		symlinkSync(outside, link);
		const refused = run(cli, 'sui-1-to-2', link, '--allow-dirty');
		expect(refused.status).toBe(1);
		expect(refused.stderr).toContain('symbolic link');
		expect(readFileSync(outside, 'utf8')).toBe(input);
	});

	it('migrates only the named file when its name contains glob characters', ({ directory }) => {
		const input = "import { Commands } from '@mysten/sui/transactions';\n";
		for (const name of ['b[1].ts', 'b1.ts', '*.ts']) {
			writeFileSync(join(directory, name), input);
		}
		expect(run(cli, 'sui-1-to-2', join(directory, 'b[1].ts'), '--allow-dirty').status).toBe(0);
		expect(readFileSync(join(directory, 'b[1].ts'), 'utf8')).toContain('TransactionCommands');
		expect(readFileSync(join(directory, 'b1.ts'), 'utf8')).toBe(input);
		expect(readFileSync(join(directory, '*.ts'), 'utf8')).toBe(input);
	});

	it('prints file names with control characters replaced', ({ directory }) => {
		const file = join(directory, 'a\u001B[2Kb.ts');
		writeFileSync(file, "import { Commands } from '@mysten/sui/transactions';\n");
		const result = run(cli, 'sui-1-to-2', file, '--dry', '--print', '--allow-dirty');
		expect(result.status).toBe(0);
		// The native engine prints its own diff header; only the CLI's --print line is checked here.
		expect(result.stdout + result.stderr).toContain('a?[2Kb.ts\n');
	});

	it('previews outside Git without --allow-dirty', ({ directory }) => {
		const file = join(directory, 'example.ts');
		const input = "import { Commands } from '@mysten/sui/transactions';";
		writeFileSync(file, input);
		const result = run(cli, 'sui-1-to-2', file, '--dry', '--print');
		expect(result.status).toBe(0);
		expect(result.stdout + result.stderr).toContain('TransactionCommands as Commands');
		expect(readFileSync(file, 'utf8')).toBe(input);
	});

	it('does not run the repository fsmonitor during the Git check', ({ directory }) => {
		const marker = join(directory, 'fsmonitor-ran');
		const monitor = join(directory, 'monitor.sh');
		writeFileSync(monitor, `#!/bin/sh\ntouch '${marker}'\nexit 1\n`, { mode: 0o755 });
		const repo = join(directory, 'repo');
		mkdirSync(repo);
		const file = join(repo, 'example.ts');
		writeFileSync(file, "import { Commands } from '@mysten/sui/transactions';\n");
		const git = (...args: Array<string>) =>
			execFileSync('git', [
				'-C',
				repo,
				'-c',
				'user.name=t',
				'-c',
				'user.email=t@example.invalid',
				'-c',
				'commit.gpgsign=false',
				...args,
			]);
		git('init', '-q');
		git('add', '.');
		git('commit', '-qm', 'init');
		git('config', 'core.fsmonitor', monitor);
		// The engine only accepts a directory target in a clean working tree.
		const result = run(cli, 'sui-1-to-2', repo);
		expect(result.status).toBe(0);
		expect(readFileSync(file, 'utf8')).toContain('TransactionCommands as Commands');
		expect(existsSync(marker)).toBe(false);
	});

	it('reports Commands on the imported transaction namespace only', ({ directory }) => {
		const file = join(directory, 'namespace.ts');
		const input = [
			"import * as tx from '@mysten/sui/transactions';",
			'export const commands = tx.Commands;',
			'export const other = (tx: Other) => tx.Commands;',
			'export const unrelated = tx.Transaction;',
		].join('\n');
		writeFileSync(file, input);
		const result = run(cli, 'sui-1-to-2', file, '--allow-dirty');
		expect(result.status).toBe(0);
		expect(result.stdout + result.stderr).toContain('namespace.ts:2 Use TransactionCommands');
		expect(result.stdout + result.stderr).not.toMatch(/namespace\.ts:[34] /u);
		expect(readFileSync(file, 'utf8')).toBe(input);
	});

	it.for(['js', 'ts', 'tsx'])(
		'recognizes CommonJS imports with the %s grammar',
		(ext, { directory }) => {
			const file = join(directory, `load.${ext}`);
			writeFileSync(
				file,
				[
					"import { createRequire } from 'node:module';",
					"require('@mysten/sui/jsonRpc');",
					"function scoped(require) { return require('@mysten/sui/jsonRpc'); }",
					"const arrow = require => require('@mysten/sui/jsonRpc');",
					"const destructured = ({ load: require }) => require('@mysten/sui/jsonRpc');",
					"function esm() { const require = createRequire(import.meta.url); return require('@mysten/sui/jsonRpc'); }",
					"function local() { const require = (name) => name; return require('@mysten/sui/jsonRpc'); }",
					"function named() { function require(name) { return name; } return require('@mysten/sui/jsonRpc'); }",
					"function expression() { const require = function (name) { return name; }; return require('@mysten/sui/jsonRpc'); }",
					"function mutable() { let require = (name) => name; return require('@mysten/sui/jsonRpc'); }",
					"function rebound() { let require = (name) => name; require = createRequire(import.meta.url); return require('@mysten/sui/jsonRpc'); }",
					"function localVar() { var require = (name) => name; return require('@mysten/sui/jsonRpc'); }",
					"function reboundVar() { var require = (name) => name; require = createRequire(import.meta.url); return require('@mysten/sui/jsonRpc'); }",
					"function hoisted() { require('@mysten/sui/jsonRpc'); var require = (name) => name; }",
				].join('\n'),
			);
			for (const id of ['sui-1-to-2', 'sui-2-to-3']) {
				const result = run(cli, id, file, '--dry', '--allow-dirty');
				const output = result.stdout + result.stderr;
				expect(result.status).toBe(0);
				expect(output).toContain(`load.${ext}:2 `);
				expect(output).toContain(`load.${ext}:6 `);
				// Only `const` function loaders are trusted; `let` and `var` loaders keep the diagnostic.
				for (const line of [10, 11, 12, 13, 14]) {
					expect(output).toContain(`load.${ext}:${line} `);
				}
				for (const line of [3, 4, 5, 7, 8, 9]) {
					expect(output).not.toContain(`load.${ext}:${line} `);
				}
			}
		},
	);

	it('reports removed client subscriptions and indirect multisig reads', ({ directory }) => {
		const client = join(directory, 'client.ts');
		writeFileSync(client, "import type { Unsubscribe } from '@mysten/sui/client';\n");
		const legacy = run(cli, 'sui-1-to-2', client, '--dry', '--allow-dirty');
		expect(legacy.status).toBe(0);
		expect(legacy.stdout + legacy.stderr).toContain('client.ts:1 Check these client exports');
		const multisig = join(directory, 'multisig.ts');
		writeFileSync(
			multisig,
			[
				"import { bcs } from '@mysten/sui/bcs';",
				'export const direct = bcs.MultiSig.parse(bytes).multisig_pk;',
				'export const { multisig_pk } = bcs.MultiSig.parse(bytes);',
			].join('\n'),
		);
		const result = run(cli, 'sui-2-to-3', multisig, '--dry', '--print', '--allow-dirty');
		const output = result.stdout + result.stderr;
		expect(result.status).toBe(0);
		expect(output).toContain('bcs.MultiSig.parse(bytes).multisigPk');
		expect(output).toContain('multisig.ts:3 Rename multisig_pk and pk_map');
		expect(output).not.toContain('multisig.ts:2 Rename');
	});

	it('reports ambiguous networks and direct reads of legacy dynamic imports', ({ directory }) => {
		const fixture = join(fixtures, 'sui-1-to-2', 'client-diagnostics');
		const file = join(directory, 'example.tsx');
		writeFileSync(file, readFileSync(join(fixture, 'input.tsx')));
		const expected = readFileSync(join(fixture, 'expected.tsx'), 'utf8');
		for (let pass = 0; pass < 2; pass++) {
			const result = run(cli, 'sui-1-to-2', file, '--allow-dirty');
			expect(result.status).toBe(0);
			const diagnostics = result.stdout + result.stderr;
			expect(
				[...diagnostics.matchAll(/example\.tsx:(\d+) Provide the Sui network/gu)].map(
					(match) => match[1],
				),
			).toEqual(['2', '3']);
			expect(
				[...diagnostics.matchAll(/example\.tsx:(\d+) Review legacy client exports/gu)].map(
					(match) => match[1],
				),
			).toEqual(['4', '5', '11', '12', '15', '18']);
			expect(readFileSync(file, 'utf8')).toBe(expected);
		}
	});

	it.for([
		{
			id: 'sui-1-to-2',
			fixture: 'client',
			snippet: 'SuiJsonRpcClient as Client',
			diagnostic: 'example.tsx:6 Provide the Sui network',
		},
		{
			id: 'sui-2-to-3',
			fixture: 'mixed',
			snippet: "export const local = 'http://127.0.0.1:9000'",
			diagnostic: 'example.tsx:1 Migrate remaining JSON-RPC',
		},
	])(
		'previews, applies and reruns $id on a single file',
		({ id, fixture, snippet, diagnostic }, { directory }) => {
			const file = join(directory, 'example.tsx');
			const input = readFileSync(join(fixtures, id, fixture, 'input.tsx'), 'utf8');
			const expected = readFileSync(join(fixtures, id, fixture, 'expected.tsx'), 'utf8');
			writeFileSync(file, input);
			const args = [cli, id, file, '--allow-dirty'];
			const preview = run(cli, '--allow-dirty', '--dry', '--print', id, '--', file);
			expect(preview.status).toBe(0);
			expect(preview.stdout + preview.stderr).toContain(snippet);
			expect(preview.stdout + preview.stderr).toContain(diagnostic);
			expect(readFileSync(file, 'utf8')).toBe(input);
			expect(run(cli, '--allow-dirty', '--', id, file).status).toBe(0);
			expect(readFileSync(file, 'utf8')).toBe(expected);
			const rerun = run(...args, '--print');
			expect(rerun.status).toBe(0);
			expect(rerun.stdout + rerun.stderr).not.toContain(snippet);
			expect(readFileSync(file, 'utf8')).toBe(expected);
		},
	);
});
