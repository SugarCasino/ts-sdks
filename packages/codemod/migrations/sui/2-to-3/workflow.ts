// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { forEachFile, step, type WorkflowContext } from 'codemod/workflow';
import addChanges from '../../add-changes.ts';
import { applyMigration } from '../../ast.ts';
import { selectSources } from '../../sources.ts';
import { migrate } from './transform.ts';

/** `output=source` prints each changed file. `file` limits the run to one file in the target. */
type Params = { output?: string; file?: string };

export default async function main({ params }: WorkflowContext<Params>) {
	const print = params.output === 'source';
	const { reduced } = await step(
		'Migrate Sui SDK source to version 3',
		forEachFile(
			selectSources(params.file),
			(file) => applyMigration({ file, migrate, print }),
			addChanges,
			{},
		),
	);
	return { changes: reduced };
}
