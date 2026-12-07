// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { html, LitElement, nothing } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { styles } from './button.styles.js';

export type ButtonVariant = 'approve' | 'reject' | 'secondary';

/** Button of the wallet. Its label goes in the slot; `busy` shows a spinner before it. */
export class Button extends LitElement {
	static override shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };

	static override styles = styles;

	static override properties = {
		variant: { type: String },
		disabled: { type: Boolean, reflect: true },
		busy: { type: Boolean },
	};

	declare variant: ButtonVariant;

	declare disabled: boolean;

	declare busy: boolean;

	constructor() {
		super();
		this.variant = 'secondary';
		this.disabled = false;
		this.busy = false;
	}

	protected override render() {
		return html`
			<button
				part="trigger"
				type="button"
				class=${classMap({ button: true, [this.variant]: true })}
				?disabled=${this.disabled}
				aria-busy=${this.busy ? 'true' : nothing}
			>
				${this.busy ? html`<span class="spinner" aria-hidden="true"></span>` : nothing}
				<slot></slot>
			</button>
		`;
	}
}
