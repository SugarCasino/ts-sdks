// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { html, LitElement, nothing } from 'lit';
import { formatAmount, typeFields } from '../format.js';
import type { BalanceChangePreview, ObjectChangePreview, TransactionPreview } from '../preview.js';
import { entry, fields } from './fields.js';
import { styles } from './transaction-preview.styles.js';

const SUI_DECIMALS = 9;

const OBJECT_CHANGE_LABELS: Record<ObjectChangePreview['change'], string> = {
	created: 'Created',
	updated: 'Updated',
	deleted: 'Deleted',
	transferred: 'Sent',
	received: 'Received',
};

/** What a transaction would do: coins, objects and fee, or a placeholder while it simulates. */
export class TransactionPreviewElement extends LitElement {
	static override styles = styles;

	static override properties = {
		preview: { attribute: false },
	};

	/** `null` while the simulation runs. */
	declare preview: TransactionPreview | null;

	constructor() {
		super();
		this.preview = null;
	}

	protected override render() {
		const { preview } = this;
		if (preview == null) {
			return html`
				<output class="pkw-skeleton" aria-label="Simulating the transaction">
					<span></span>
					<span></span>
				</output>
			`;
		}

		if (preview.status === 'unavailable') {
			return html`
				<p class="pkw-notice">
					This transaction could not be simulated. Approve it only if you trust the app.
				</p>
			`;
		}

		const { names } = preview;
		const outflow = preview.balanceChanges.filter(({ amount }) => amount < 0n);
		const inflow = preview.balanceChanges.filter(({ amount }) => amount > 0n);
		const removed = preview.objectChanges.filter(({ change }) => change === 'transferred').length;
		return html`
			${
				removed > 0
					? html`
							<div class="pkw-summary">
								<h2>Approve ownership transfer?</h2>
								<p class="pkw-text">
									This transaction will remove ${removed} ${removed === 1 ? 'object' : 'objects'}
									from your account.
								</p>
							</div>
						`
					: nothing
			}
			${
				preview.status === 'failure'
					? html`<p class="pkw-error" role="alert">This transaction will fail: ${preview.error}</p>`
					: nothing
			}
			${coinPanel('Potential coin outflow', outflow)} ${coinPanel('Expected coin inflow', inflow)}
			${
				preview.objectChanges.length > 0
					? html`
							<section class="pkw-panel">
								<h2 class="pkw-panel-head">Object changes</h2>
								<ul class="pkw-rows">
									${preview.objectChanges.map(({ objectId, objectType, change, owner }) =>
										entry(
											OBJECT_CHANGE_LABELS[change],
											fields(
												[
													{ label: 'Object', address: objectId },
													...typeFields(objectType),
													owner != null && owner.startsWith('0x')
														? { label: 'Owner', address: owner }
														: { label: 'Owner', value: owner ?? 'Unknown' },
												],
												names,
											),
										),
									)}
								</ul>
							</section>
						`
					: nothing
			}
			<section class="pkw-panel">
				<h2 class="pkw-panel-head">Network fee</h2>
				<ul class="pkw-rows">
					<li>
						<span class="pkw-text">You will pay</span>
						<span class="pkw-value">
							${formatAmount(preview.networkFee, SUI_DECIMALS, false)} SUI
						</span>
					</li>
				</ul>
			</section>
		`;
	}
}

function coinPanel(title: string, changes: Array<BalanceChangePreview>) {
	if (changes.length === 0) {
		return nothing;
	}

	return html`
		<section class="pkw-panel">
			<h2 class="pkw-panel-head">${title}</h2>
			<ul class="pkw-rows">
				${changes.map(
					({ coinType, symbol, decimals, amount }) => html`
						<li>
							<span title=${coinType}>${symbol}</span>
							<strong class=${amount < 0n ? 'pkw-negative' : 'pkw-positive'}>
								${formatAmount(amount, decimals)}
							</strong>
						</li>
					`,
				)}
			</ul>
		</section>
	`;
}
