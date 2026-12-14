// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { fail } from 'codemod/workflow';

export default function main() {
	fail('Specify a migration with --workflow-name <migration>', { exitCode: 1 });
}
