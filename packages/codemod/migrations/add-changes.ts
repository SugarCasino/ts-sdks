// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { FileReducer } from 'codemod/workflow';

type Changes = Record<string, number>;

const addChanges: FileReducer<Changes, Changes> = (total, changes) => {
	const sum = { ...total };
	for (const [change, count] of Object.entries(changes)) {
		sum[change] = (sum[change] ?? 0) + count;
	}
	return sum;
};

export default addChanges;
