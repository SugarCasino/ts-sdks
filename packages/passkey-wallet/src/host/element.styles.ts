// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { css } from 'lit';
import { sharedStyles } from './styles/index.js';

export const styles = [
	sharedStyles,
	css`
		.pkw-page {
			display: grid;
			min-height: 100vh;
			margin: 0;
			padding: 16px;
			place-items: center;
			background: var(--_pkw-background);
			color: var(--_pkw-text);
			font-family: var(--_pkw-font);
			font-size: 15px;
			line-height: 1.5;
		}

		/*
		 * In the popup the card is the window. In a larger window it stays a card at most
		 * 600 px wide and as tall as the window, with the actions at the bottom.
		 */
		.pkw-card {
			display: flex;
			width: min(100%, 600px);
			height: calc(100vh - 32px);
			flex-direction: column;
			padding: 20px 24px 24px;
			gap: 20px;
			overflow-y: auto;
			border-radius: var(--_pkw-radius);
			background: var(--_pkw-surface);
			box-shadow: 0 24px 64px rgb(0 0 0 / 32%);
		}

		.pkw-header {
			position: relative;
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 8px;
			color: var(--_pkw-muted);
			font-size: 14px;
			font-weight: 600;
		}

		.pkw-header img {
			width: 22px;
			height: 22px;
			border-radius: 6px;
		}

		.pkw-network {
			position: absolute;
			right: 0;
			padding: 2px 10px;
			border-radius: 999px;
			background: color-mix(in srgb, var(--_pkw-accent) 16%, transparent);
			color: var(--_pkw-accent);
			font-size: 12px;
			font-weight: 600;
			white-space: nowrap;
		}

		.pkw-footer {
			margin: 0;
			color: var(--_pkw-muted);
			font-size: 12px;
			text-align: center;
		}

		@media (max-width: 480px) {
			.pkw-page {
				padding: 0;
				place-items: stretch;
			}

			.pkw-card {
				height: 100vh;
				border: none;
				border-radius: 0;
				box-shadow: none;
			}
		}
	`,
];
