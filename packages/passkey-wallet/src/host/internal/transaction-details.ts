// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { html, LitElement } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { commandArguments, inputFields, type Names, type TransactionData } from '../format.js';
import { entry, fields } from './fields.js';
import { styles } from './transaction-details.styles.js';

type Tab = 'inputs' | 'commands';

/** Folded panel with the inputs and the commands of a transaction, in two tabs. */
export class TransactionDetailsElement extends LitElement {
	static override styles = styles;

	static override properties = {
		data: { attribute: false },
		names: { attribute: false },
		tab: { state: true },
	};

	declare data: TransactionData | null;

	declare names: Names;

	declare private tab: Tab;

	constructor() {
		super();
		this.data = null;
		this.names = {};
		this.tab = 'inputs';
	}

	protected override render() {
		const { data, names } = this;
		if (data == null) {
			return null;
		}

		const { commands, inputs } = data;
		return html`
			<details class="pkw-panel">
				<summary class="pkw-panel-head pkw-fold">Transaction details</summary>
				<div class="pkw-panel-body">
					<div class="pkw-tabs" role="tablist" data-tab=${this.tab}>
						${this.#tab('inputs', 'Inputs')} ${this.#tab('commands', 'Transactions')}
					</div>
					${keyed(
						// A new list for each tab, so an entry folded in one is not folded in the other.
						this.tab,
						html`
							<ul class="pkw-rows" role="tabpanel">
								${
									this.tab === 'inputs'
										? inputs.map((input, index) =>
												entry(`Input ${index}`, fields(inputFields(input), names)),
											)
										: commands.map((command) =>
												entry(
													command.$kind,
													html`<p class="pkw-command">${commandText(command, inputs, names)}</p>`,
												),
											)
								}
							</ul>
						`,
					)}
				</div>
			</details>
		`;
	}

	#tab(value: Tab, label: string) {
		return html`
			<button
				type="button"
				role="tab"
				aria-selected=${this.tab === value ? 'true' : 'false'}
				@click=${() => {
					this.tab = value;
				}}
			>
				${label}
			</button>
		`;
	}
}

/** `(key: value, …)`, built without markup whitespace, which would show as spaces. */
function commandText(
	command: TransactionData['commands'][number],
	inputs: TransactionData['inputs'],
	names: Names,
) {
	const parts = commandArguments(command, inputs, names).flatMap(
		({ key, value, emphasized }, position) => [
			position > 0 ? ', ' : '',
			`${key}: `,
			emphasized ? html`<strong>${value}</strong>` : value,
		],
	);
	return ['(', ...parts, ')'];
}
