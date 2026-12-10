// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assertTree, fixtures, runWorkflow } from 'codemod/testing';
import { describe, expect, it } from 'vitest';
import manifest from '../package.json' with { type: 'json' };

const migrations = Object.entries(manifest.codemods);

describe.each(migrations)('%s workflow', (id, directory) => {
	const workflow = new URL(`../${directory}/workflow.ts`, import.meta.url);

	it.each(fixtures(new URL(`../tests/fixtures/${id}`, import.meta.url)))(
		'migrates the $name fixture and reports its change counts',
		async (fixture) => {
			const run = await runWorkflow(workflow, {
				target: fixture.input,
				params: fixture.params,
				// The CLI runtime `codemod workflow run` uses. The default Node.js host gives different output on 7 fixtures.
				host: 'quickjs',
			});
			assertTree(run, fixture.expected);
			const counts = readFileSync(join(fixture.dir, 'changes.json'), 'utf8');
			expect(run.output).toEqual({ changes: JSON.parse(counts) as unknown });
		},
	);
});
