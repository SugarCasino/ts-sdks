// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

type Changes = Record<string, number>;

export default function addChanges(total: Changes, changes: Changes): Changes {
	const sum = { ...total };
	for (const [change, count] of Object.entries(changes)) {
		sum[change] = (sum[change] ?? 0) + count;
	}
	return sum;
}
