#!/usr/bin/env node
// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0
import { runSugarCli } from './cli.js';
import { withoutPackageBinaries } from './utils/command.js';

if (process.env['PATH'] != null) {
	process.env['PATH'] = withoutPackageBinaries(process.env['PATH']);
}

await runSugarCli();
