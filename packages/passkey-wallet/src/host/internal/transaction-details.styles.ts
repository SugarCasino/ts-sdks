// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { css } from 'lit';
import { sharedStyles } from '../styles/index.js';
import { fieldStyles } from './fields.styles.js';

export const styles = [
	sharedStyles,
	fieldStyles,
	css`
		.pkw-panel-body {
			padding: 12px 0 0;
		}

		.pkw-tabs {
			position: relative;
			display: grid;
			margin: 0 16px 4px;
			padding: 4px;
			grid-template-columns: 1fr 1fr;
			border-radius: 999px;
			background: rgb(0 0 0 / 22%);
			box-shadow: inset 0 0 0 1px var(--_pkw-border);
		}

		/* Thumb that slides under the selected tab. */
		.pkw-tabs::before {
			position: absolute;
			top: 4px;
			bottom: 4px;
			left: 4px;
			width: calc(50% - 4px);
			border-radius: 999px;
			background: var(--_pkw-panel-head);
			box-shadow: 0 2px 8px rgb(0 0 0 / 30%);
			content: '';
			transition: transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
		}

		.pkw-tabs[data-tab='commands']::before {
			transform: translateX(100%);
		}

		.pkw-tabs button {
			position: relative;
			padding: 8px;
			border: none;
			border-radius: 999px;
			background: transparent;
			color: var(--_pkw-muted);
			cursor: pointer;
			font: inherit;
			font-size: 14px;
			font-weight: 500;
			transition: color 220ms ease;
		}

		.pkw-tabs button:hover,
		.pkw-tabs button[aria-selected='true'] {
			color: var(--_pkw-text);
		}

		.pkw-tabs button:focus-visible {
			outline: 2px solid var(--_pkw-accent);
			outline-offset: 2px;
		}

		.pkw-command {
			margin: 0;
			color: var(--_pkw-muted);
			font-size: 13px;
			overflow-wrap: anywhere;
		}

		.pkw-command strong {
			color: var(--_pkw-text);
			font-weight: 600;
		}

		@media (prefers-reduced-motion: reduce) {
			.pkw-tabs::before,
			.pkw-tabs button {
				transition: none;
			}
		}
	`,
];
