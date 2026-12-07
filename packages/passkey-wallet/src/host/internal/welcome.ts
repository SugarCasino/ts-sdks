// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { html, LitElement, nothing } from 'lit';
import { shortAddress } from '../format.js';
import { styles } from './welcome.styles.js';

/** Page shown when someone opens the wallet directly, with the address saved on this device. */
export class WelcomeElement extends LitElement {
	static override styles = styles;

	static override properties = {
		walletName: { attribute: false },
		address: { attribute: false },
		copied: { state: true },
	};

	declare walletName: string;

	declare address: string | null;

	declare private copied: boolean;

	constructor() {
		super();
		this.walletName = '';
		this.address = null;
		this.copied = false;
	}

	async #copy(value: string) {
		await navigator.clipboard.writeText(value);
		this.copied = true;
	}

	protected override render() {
		const { address } = this;
		return html`
			<div class="pkw-stack">
				<h1 class="pkw-title">Welcome to your wallet</h1>
				<p class="pkw-text">
					A Sui wallet that opens with Face ID, Touch ID or your device’s passkey. No extension, no
					seed phrase.
				</p>
			</div>
			${
				address == null
					? nothing
					: html`
							<div class="pkw-account">
								<div>
									<span class="pkw-label">Wallet on this device</span>
									<code title=${address}>${shortAddress(address)}</code>
								</div>
								<passkey-wallet-button @click=${() => void this.#copy(address)}>
									${this.copied ? 'Copied' : 'Copy'}
								</passkey-wallet-button>
							</div>
						`
			}
			<ul class="pkw-features">
				<li>
					<strong>Only you hold the key</strong>
					<span>Apps ask for your approval, never for your key.</span>
				</li>
				<li>
					<strong>On all your devices</strong>
					<span>Your passkey syncs with your password manager.</span>
				</li>
				<li>
					<strong>Nothing to install</strong>
					<span>It opens in a window when an app needs it.</span>
				</li>
			</ul>
			<p class="pkw-text pkw-hint">
				Open ${this.walletName} from an app that uses it to connect or approve a request.
			</p>
		`;
	}
}
