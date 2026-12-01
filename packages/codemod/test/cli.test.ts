// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const cli = fileURLToPath(new URL('../src/bin.ts', import.meta.url));
const fixtures = fileURLToPath(new URL('../tests/fixtures', import.meta.url));
const transform = fileURLToPath(new URL('../scripts/codemod.ts', import.meta.url));

function run(...args: Array<string>) {
	return spawnSync(process.execPath, args, {
		encoding: 'utf8',
		env: { ...process.env, DISABLE_ANALYTICS: '1' },
	});
}

describe('sui-2-to-3', () => {
	it('matches the JSSG input and expected fixtures', () => {
		const engine = fileURLToPath(import.meta.resolve('codemod/codemod'));
		const report = execFileSync(
			process.execPath,
			[engine, 'jssg', 'test', '-l', 'tsx', transform, fixtures, '--disable-analytics'],
			{ encoding: 'utf8' },
		);
		expect(report).toContain('test result: ok');
	});

	it('lists the Sui migration and rejects an unknown transform', () => {
		expect(run(cli, '--list').stdout.trim()).toBe('sui-2-to-3');
		expect(run(cli, 'other', '.').status).toBe(1);
	});

	it('previews, applies and reruns the migration on a single file', () => {
		const directory = mkdtempSync(join(tmpdir(), 'sui-codemod-'));
		try {
			const file = join(directory, 'example.tsx');
			const input = readFileSync(join(fixtures, 'mixed/input.tsx'), 'utf8');
			const expected = readFileSync(join(fixtures, 'mixed/expected.tsx'), 'utf8');
			writeFileSync(file, input);
			const args = [cli, 'sui-2-to-3', file, '--allow-dirty'];
			const preview = run(...args, '--dry', '--print');
			expect(preview.status).toBe(0);
			expect(preview.stdout).toContain("export const local = 'http://127.0.0.1:9000'");
			expect(preview.stdout + preview.stderr).toContain('example.tsx:1 Migrate remaining JSON-RPC');
			expect(readFileSync(file, 'utf8')).toBe(input);
			expect(run(...args).status).toBe(0);
			expect(readFileSync(file, 'utf8')).toBe(expected);
			expect(run(...args).status).toBe(0);
			expect(readFileSync(file, 'utf8')).toBe(expected);
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});
});
