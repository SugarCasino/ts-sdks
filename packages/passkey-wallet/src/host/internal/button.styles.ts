// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { css } from 'lit';
import { sharedStyles } from '../styles/index.js';

export const styles = [
	sharedStyles,
	css`
		:host {
			display: inline-flex;
		}

		:host([disabled]) {
			pointer-events: none;
		}

		.button {
			display: inline-flex;
			width: 100%;
			min-height: 48px;
			align-items: center;
			justify-content: center;
			padding: 0 20px;
			gap: 8px;
			border: 1px solid transparent;
			border-radius: 999px;
			cursor: pointer;
			font-weight: 600;
			transition:
				background-color 120ms ease,
				border-color 120ms ease;
		}

		.button:focus-visible {
			outline: 3px solid color-mix(in srgb, var(--_pkw-accent) 55%, transparent);
			outline-offset: 2px;
		}

		.button:disabled {
			cursor: default;
			opacity: 0.6;
		}

		.button.approve {
			background: var(--_pkw-approve);
			color: var(--_pkw-on-approve);
		}

		.button.approve:hover:not(:disabled) {
			background: var(--_pkw-approve-hover);
		}

		.button.reject {
			background: var(--_pkw-reject);
			color: var(--_pkw-on-reject);
		}

		.button.reject:hover:not(:disabled) {
			background: var(--_pkw-reject-hover);
		}

		.button.secondary {
			min-height: 36px;
			padding: 0 16px;
			border-color: var(--_pkw-border);
			color: var(--_pkw-text);
			font-size: 14px;
		}

		.button.secondary:hover:not(:disabled) {
			background: var(--_pkw-surface-raised);
		}

		.spinner {
			width: 16px;
			height: 16px;
			border: 2px solid currentcolor;
			border-right-color: transparent;
			border-radius: 50%;
			animation: spin 700ms linear infinite;
		}

		@keyframes spin {
			to {
				transform: rotate(1turn);
			}
		}

		@media (prefers-reduced-motion: reduce) {
			.button {
				transition: none;
			}

			.spinner {
				animation-duration: 2s;
			}
		}
	`,
];
