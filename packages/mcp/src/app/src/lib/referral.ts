// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { AnyRecord } from '../../../utils/record.js';

export function claimLabel(kind: unknown): unknown {
	return kind === 'commission'
		? 'Commission'
		: kind === 'level-up-usd-rewards'
			? 'Level-up USD rewards'
			: kind;
}

/** Notes from the referral result, else from the transaction plan. */
export function referralNotes({
	referral,
	plan,
}: {
	referral: AnyRecord;
	plan: AnyRecord;
}): Array<string> {
	return Array.isArray(referral['notes'])
		? referral['notes'].filter((note): note is string => typeof note === 'string')
		: Array.isArray(plan['notes'])
			? plan['notes'].filter((note): note is string => typeof note === 'string')
			: [];
}
