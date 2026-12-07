// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { html, nothing, type TemplateResult } from 'lit';
import { type Field, type Names, shortAddress } from '../format.js';

/** One row of a panel that folds, such as an input or a command. Needs `fieldStyles`. */
export function entry(title: string, content: TemplateResult) {
	return html`
		<li class="pkw-entry">
			<details open>
				<summary class="pkw-fold">${title}</summary>
				${content}
			</details>
		</li>
	`;
}

export function fields(rows: Array<Field>, names: Names) {
	return html`
		<dl class="pkw-fields">
			${rows.map(
				(row) => html`
					<dt>${row.label}</dt>
					<dd>
						${'address' in row ? addressLabel(row.address, names) : html`<span title=${row.title ?? nothing}>${row.value}</span>`}
					</dd>
				`,
			)}
		</dl>
	`;
}

/** An address, after its SuiNS name when it has one. */
function addressLabel(value: string, names: Names) {
	const name = names[value];
	return html`
		<span title=${value}>
			${
				name == null
					? shortAddress(value)
					: html`${name} <span class="pkw-address">${shortAddress(value)}</span>`
			}
		</span>
	`;
}
