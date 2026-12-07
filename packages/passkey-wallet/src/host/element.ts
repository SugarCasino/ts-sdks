// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { html, LitElement, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { ICON } from '../icon.js';
import { styles } from './element.styles.js';
import { networkName } from './format.js';
import {
	createPasskeyWalletHost,
	type PasskeyWalletHost,
	type PasskeyWalletHostOptions,
} from './host.js';
import { ApprovalElement } from './internal/approval.js';
import { Button } from './internal/button.js';
import { TransactionDetailsElement } from './internal/transaction-details.js';
import { TransactionPreviewElement } from './internal/transaction-preview.js';
import { WelcomeElement } from './internal/welcome.js';
import { pageStyles } from './styles/index.js';

/** Tag of the wallet page element. */
export const PASSKEY_WALLET_HOST_TAG = 'passkey-wallet-host';

export type PasskeyWalletHostElementOptions = PasskeyWalletHostOptions & {
	/** Logo of the wallet at the top of every screen, as a URL or data URL. Defaults to a passkey. */
	icon?: string;
};

type State = { host: PasskeyWalletHost } | { error: string } | null;

/**
 * `<passkey-wallet-host>`: the wallet page for the dApps listed in `allowedOrigins`, with approval
 * screens in popups and nothing in the hidden frame. Set `options` once, then the element starts
 * the host. Render it alone on a dedicated origin with a strict Content Security Policy.
 */
export class PasskeyWalletHostElement extends LitElement {
	static override styles = styles;

	static override properties = {
		options: { attribute: false },
		state: { state: true },
	};

	/** Options of the wallet host. Read once, when first set on a connected element. */
	declare options: PasskeyWalletHostElementOptions | undefined;

	declare private state: State;

	#started = false;

	#stop: (() => void) | undefined;

	constructor() {
		super();
		this.state = null;
	}

	override connectedCallback() {
		super.connectedCallback();
		adoptPageStyles();
		this.#start();
	}

	override disconnectedCallback() {
		super.disconnectedCallback();
		// A frame stops answering when the element leaves the page, and starts again if it comes back.
		this.#stop?.();
		this.#stop = undefined;
		this.#started = false;
		this.state = null;
	}

	protected override willUpdate(changed: PropertyValues<this>) {
		if (changed.has('options')) {
			this.#start();
		}
	}

	#start() {
		const { options } = this;
		if (this.#started || options == null || !this.isConnected) {
			return;
		}

		this.#started = true;
		createPasskeyWalletHost(options).then(
			(host) => {
				if (host.mode === 'frame') {
					this.#stop = host.stop;
				}

				this.state = { host };
			},
			(error: unknown) => {
				this.state = { error: error instanceof Error ? error.message : String(error) };
			},
		);
	}

	protected override render() {
		const { state, options } = this;
		if (state == null || options == null) {
			return nothing;
		}

		if ('error' in state) {
			return this.#card(html`
				<h1 class="pkw-title">Wallet unavailable</h1>
				<p class="pkw-error" role="alert">${state.error}</p>
			`);
		}

		const { host } = state;
		switch (host.mode) {
			case 'idle': {
				return this.#card(html`
					<passkey-wallet-welcome
						.walletName=${options.webauthn.rpName}
						.address=${host.address}
					></passkey-wallet-welcome>
				`);
			}

			case 'invalid': {
				return this.#card(html`
					<h1 class="pkw-title">Request refused</h1>
					<p class="pkw-error" role="alert">${host.reason}</p>
				`);
			}

			case 'frame': {
				return nothing;
			}

			default: {
				const { request } = host;
				return this.#card(
					html`<passkey-wallet-approval .approval=${host}></passkey-wallet-approval>`,
					'chain' in request ? request.chain : null,
				);
			}
		}
	}

	#card(content: TemplateResult, chain: string | null = null) {
		return html`
			<main class="pkw-page">
				<section class="pkw-card">
					<header class="pkw-header">
						<img src=${this.options?.icon ?? ICON} alt="" />
						<span>${this.options?.webauthn.rpName}</span>
						${chain == null ? nothing : html`<span class="pkw-network">${networkName(chain)}</span>`}
					</header>
					${content}
					<p class="pkw-footer">Your key stays on your device. Apps never see it.</p>
				</section>
			</main>
		`;
	}
}

let pageStylesAdopted = false;

/** The element fills the window: drop the body margin and paint the page behind it. */
function adoptPageStyles() {
	if (pageStylesAdopted) {
		return;
	}

	pageStylesAdopted = true;
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(pageStyles);
	document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}

declare global {
	interface HTMLElementTagNameMap {
		[PASSKEY_WALLET_HOST_TAG]: PasskeyWalletHostElement;
	}
}

// The inner elements are registered here, with the page element, so importing this module is the
// only side effect. Their tags are global: the wallet page is alone on its origin.
const ELEMENTS: Array<[string, CustomElementConstructor]> = [
	['passkey-wallet-button', Button],
	['passkey-wallet-welcome', WelcomeElement],
	['passkey-wallet-approval', ApprovalElement],
	['passkey-wallet-transaction-preview', TransactionPreviewElement],
	['passkey-wallet-transaction-details', TransactionDetailsElement],
	[PASSKEY_WALLET_HOST_TAG, PasskeyWalletHostElement],
];

if (typeof customElements !== 'undefined') {
	for (const [tag, element] of ELEMENTS) {
		if (customElements.get(tag) == null) {
			customElements.define(tag, element);
		}
	}
}
