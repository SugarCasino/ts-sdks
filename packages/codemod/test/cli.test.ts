// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
		const engine = fileURLToPath(import.meta.resolve('codemod/codemod'));
		const report = execFileSync(
			process.execPath,
			[engine, 'jssg', 'test', '-l', 'tsx', transform, join(fixtures, id), '--disable-analytics'],
			{ encoding: 'utf8' },
		);
		expect(report).toContain('test result: ok');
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
		const engine = fileURLToPath(import.meta.resolve('codemod/codemod'));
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
			expect(preview.stdout).toContain(snippet);
			expect(preview.stdout + preview.stderr).toContain(diagnostic);
			expect(readFileSync(file, 'utf8')).toBe(input);
			expect(run(cli, '--allow-dirty', '--', id, file).status).toBe(0);
			expect(readFileSync(file, 'utf8')).toBe(expected);
			expect(run(...args).status).toBe(0);
			expect(readFileSync(file, 'utf8')).toBe(expected);
		},
	);
});
