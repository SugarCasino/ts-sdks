// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { css } from 'lit';
import { sharedStyles } from '../styles/index.js';

export const styles = [
	sharedStyles,
	css`
		:host {
			display: flex;
			min-height: 0;
			flex: 1;
			flex-direction: column;
			gap: 20px;
		}

		.pkw-requester {
			display: flex;
			align-items: center;
			margin: 8px 0 4px;
			gap: 16px;
		}

		.pkw-requester .pkw-title {
			margin-bottom: 2px;
			font-weight: 600;
		}

		.pkw-avatar {
			display: grid;
			width: 52px;
			height: 52px;
			flex: none;
			place-items: center;
			border-radius: 14px;
			background: var(--_pkw-accent);
			color: var(--_pkw-on-accent);
			font-size: 18px;
			font-weight: 700;
		}

		.pkw-avatar:is(img) {
			object-fit: cover;
			background: var(--_pkw-surface);
		}

		.pkw-origin {
			color: var(--_pkw-muted);
			font-size: 14px;
			word-break: break-all;
		}

		.pkw-body {
			display: flex;
			min-height: 0;
			flex: 1;
			flex-direction: column;
			margin: 0 -24px;
			padding: 0 24px;
			gap: 16px;
			overflow-y: auto;
		}

		.pkw-permissions {
			display: flex;
			flex-direction: column;
			margin: 0;
			padding: 14px 16px;
			gap: 14px;
			list-style: none;
		}

		.pkw-permissions li {
			display: flex;
			align-items: center;
			gap: 12px;
		}

		.pkw-permissions strong {
			display: block;
			font-weight: 600;
		}

		.pkw-permissions li > span:last-child > span {
			color: var(--_pkw-muted);
			font-size: 14px;
		}

		.pkw-permission-icon {
			display: grid;
			width: 32px;
			height: 32px;
			flex: none;
			place-items: center;
			border-radius: 50%;
			background: color-mix(in srgb, var(--_pkw-accent) 14%, transparent);
			color: var(--_pkw-accent);
		}

		.pkw-permission-icon svg {
			width: 18px;
			height: 18px;
			fill: none;
			stroke: currentcolor;
			stroke-linecap: round;
			stroke-linejoin: round;
			stroke-width: 2;
		}

		.pkw-message {
			max-height: 320px;
			margin: 0;
			padding: 12px 16px;
			overflow: auto;
			font-size: 14px;
			white-space: pre-wrap;
			overflow-wrap: anywhere;
		}

		.pkw-actions {
			display: flex;
			margin-top: auto;
			gap: 10px;
		}

		.pkw-actions passkey-wallet-button {
			flex: 1;
		}
	`,
];
