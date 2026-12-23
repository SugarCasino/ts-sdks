// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { JSX } from 'react';
import { asRecord } from '../../../utils/record.js';
import { DefinitionList, ListPanel, Panel } from '../components/inspector-components.js';
import { baseUnitsText } from '../lib/format.js';
import { claimLabel, referralNotes } from '../lib/referral.js';

export function ReferralView({ payload }: { payload: unknown }): JSX.Element {
	const result = asRecord(payload);
	const referral = asRecord(result['referral']);
	const plan = asRecord(result['plan']);
	const amount =
		typeof referral['amountDisplay'] === 'string'
			? baseUnitsText({ display: referral['amountDisplay'], raw: String(referral['amount']) })
			: referral['amount'];
	const notes = referralNotes({ referral, plan });
	const target = typeof plan['target'] === 'string' ? [plan['target']] : [];

	return (
		<>
			<section className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
				<Panel title="Referrer">
					<DefinitionList
						entries={[
							['Network', result['network']],
							['Address', result['owner']],
							['Reward', claimLabel(referral['kind'])],
							['Coin type', referral['coinType']],
						]}
					/>
				</Panel>
				<Panel title="Claimable reward">
					<DefinitionList
						entries={[
							['Amount', amount],
							['Package ID', referral['packageId']],
						]}
					/>
				</Panel>
			</section>
			<ListPanel className="targets" items={target} title="Claim target" />
			<ListPanel className="notes" items={notes} title="Notes" />
		</>
	);
}
