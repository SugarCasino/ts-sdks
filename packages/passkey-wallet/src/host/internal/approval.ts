// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Task, TaskStatus } from '@lit/task';
import { html, LitElement, nothing, type TemplateResult } from 'lit';
import { readableMessage, shortAddress } from '../format.js';
import type { PasskeyWalletHost, PasskeyWalletHostRequest } from '../host.js';
import { styles } from './approval.styles.js';
import { eyeIcon } from './icons/eye-icon.js';
import { penIcon } from './icons/pen-icon.js';

const TITLES: Record<PasskeyWalletHostRequest['kind'], string> = {
	connect: 'Connection request',
	create: 'Create your wallet',
	transaction: 'Transaction request',
	'personal-message': 'Signature request',
};

const APPROVE_LABELS: Record<PasskeyWalletHostRequest['kind'], string> = {
	connect: 'Approve',
	create: 'Create',
	transaction: 'Approve',
	'personal-message': 'Sign',
};

export type Approval = Extract<PasskeyWalletHost, { mode: 'popup' }>;

/** A request of a dApp, with what it asks and the Approve and Reject buttons. */
export class ApprovalElement extends LitElement {
	static override styles = styles;

	static override properties = {
		approval: { attribute: false },
	};

	declare approval: Approval | null;

	/** Simulation of a transaction request. Starts again when the request changes. */
	#preview = new Task(this, {
		task: async ([approval]) =>
			approval?.request.kind === 'transaction' ? approval.request.preview : null,
		args: () => [this.approval] as const,
	});

	/** The passkey prompt and the signature, run when the user approves. */
	#approve = new Task(this, {
		task: async ([approve]: readonly [() => Promise<void>]) => approve(),
		autoRun: false,
	});

	constructor() {
		super();
		this.approval = null;
	}

	protected override render() {
		if (this.approval == null) {
			return nothing;
		}

		const { request, approve, reject } = this.approval;
		const pending = this.#approve.status === TaskStatus.PENDING;
		const { error } = this.#approve;
		return html`
			${requester(request)}
			<div class="pkw-body">
				${this.#details(request)}
				${
					this.#approve.status === TaskStatus.ERROR
						? html`<p class="pkw-error" role="alert">
								${error instanceof Error ? error.message : 'Something went wrong. Try again.'}
							</p>`
						: nothing
				}
			</div>
			<div class="pkw-actions">
				<passkey-wallet-button variant="reject" ?disabled=${pending} @click=${reject}>
					Reject
				</passkey-wallet-button>
				<passkey-wallet-button
					variant="approve"
					?disabled=${pending}
					?busy=${pending}
					@click=${() => void this.#approve.run([approve])}
				>
					${pending ? 'Waiting for your passkey' : APPROVE_LABELS[request.kind]}
				</passkey-wallet-button>
			</div>
		`;
	}

	#details(request: PasskeyWalletHostRequest) {
		switch (request.kind) {
			case 'connect': {
				return html`
					<section class="pkw-panel">
						<h2 class="pkw-panel-head">${request.appName} will be able to:</h2>
						<ul class="pkw-permissions">
							${permission(
								'See your wallet address',
								'Like your balance, it is public on Sui.',
								eyeIcon,
							)}
							${permission('Ask you to sign', 'For transactions and messages.', penIcon)}
						</ul>
					</section>
				`;
			}

			case 'create': {
				return html`
					<p class="pkw-text">
						Your device saves a new passkey. It opens this wallet on every device where your
						passkeys sync.
					</p>
					<p class="pkw-notice">
						Nobody can recover this wallet if you lose the passkey, not even this app.
					</p>
				`;
			}

			case 'personal-message': {
				return html`
					<section class="pkw-panel">
						<h2 class="pkw-panel-head">Message</h2>
						<p class="pkw-message">${readableMessage(request.message)}</p>
					</section>
				`;
			}

			default: {
				const preview = this.#preview.status === TaskStatus.COMPLETE ? this.#preview.value : null;
				const names = preview == null || preview.status === 'unavailable' ? {} : preview.names;
				return html`
					<passkey-wallet-transaction-preview
						.preview=${preview}
					></passkey-wallet-transaction-preview>
					<passkey-wallet-transaction-details
						.data=${request.transaction.getData()}
						.names=${names}
					></passkey-wallet-transaction-details>
				`;
			}
		}
	}
}

function requester(request: PasskeyWalletHostRequest) {
	const { appName, appIcon, origin } = request;
	const address = 'address' in request ? request.address : null;
	return html`
		<div class="pkw-requester">
			${
				appIcon == null
					? html`<span class="pkw-avatar" aria-hidden="true">
							${(appName.trim()[0] ?? '?').toUpperCase()}
						</span>`
					: html`<img class="pkw-avatar" src=${appIcon} alt="" />`
			}
			<div>
				<h1 class="pkw-title">${TITLES[request.kind]}</h1>
				<span class="pkw-origin" title=${appName}>
					From <u>${new URL(origin).host}</u>
					${
						address == null
							? nothing
							: html` for <span title=${address}>${shortAddress(address)}</span>`
					}
				</span>
			</div>
		</div>
	`;
}

function permission(title: string, detail: string, icon: TemplateResult) {
	return html`
		<li>
			<span class="pkw-permission-icon">${icon}</span>
			<span>
				<strong>${title}</strong>
				<span>${detail}</span>
			</span>
		</li>
	`;
}
