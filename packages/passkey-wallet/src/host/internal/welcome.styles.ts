// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { css } from 'lit';
import { sharedStyles } from '../styles/index.js';

export const styles = [
	sharedStyles,
	css`
		:host {
			display: flex;
			flex-direction: column;
			gap: 20px;
		}

		.pkw-stack {
			display: flex;
			flex-direction: column;
			gap: 8px;
		}

		.pkw-account {
			display: flex;
			align-items: center;
			justify-content: space-between;
			padding: 12px 12px 12px 16px;
			gap: 12px;
			border-radius: 14px;
			background: var(--_pkw-surface-raised);
		}

		.pkw-label {
			display: block;
			color: var(--_pkw-muted);
			font-size: 12px;
		}

		.pkw-account code {
			font-family: var(--_pkw-mono);
			font-size: 15px;
		}

		.pkw-features {
			overflow: hidden;
			border: 1px solid var(--_pkw-border);
			border-radius: 12px;
		}

		.pkw-features li {
			position: relative;
			display: flex;
			flex-direction: column;
			padding: 10px 12px 10px 40px;
			gap: 2px;
		}

		.pkw-features li + li {
			border-top: 1px solid var(--_pkw-border);
		}

		/* Check mark drawn in CSS, so a strict img-src needs nothing more. */
		.pkw-features li::before {
			position: absolute;
			top: 16px;
			left: 14px;
			width: 12px;
			height: 6px;
			border-bottom: 2px solid var(--_pkw-accent);
			border-left: 2px solid var(--_pkw-accent);
			content: '';
			transform: rotate(-45deg);
		}

		.pkw-features span {
			color: var(--_pkw-muted);
			font-size: 14px;
		}

		.pkw-hint {
			font-size: 14px;
			text-align: center;
		}
	`,
];
