// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { css } from 'lit';
import { sharedStyles } from '../styles/index.js';
import { fieldStyles } from './fields.styles.js';

export const styles = [
	sharedStyles,
	fieldStyles,
	css`
		:host {
			display: flex;
			flex-direction: column;
			gap: 16px;
		}

		.pkw-summary {
			text-align: center;
		}

		.pkw-summary h2 {
			margin-bottom: 4px;
			font-size: 20px;
			font-weight: 700;
		}

		.pkw-negative {
			color: var(--_pkw-danger);
		}

		.pkw-positive {
			color: var(--_pkw-positive);
		}

		.pkw-value {
			min-width: 0;
			overflow-wrap: anywhere;
			text-align: right;
		}

		.pkw-skeleton {
			display: flex;
			flex-direction: column;
			gap: 12px;
		}

		.pkw-skeleton span {
			height: 96px;
			border-radius: 16px;
			background: linear-gradient(
				90deg,
				var(--_pkw-panel) 30%,
				var(--_pkw-panel-head) 50%,
				var(--_pkw-panel) 70%
			);
			background-size: 300% 100%;
			animation: pkw-shimmer 1.2s ease-in-out infinite;
		}

		.pkw-skeleton span + span {
			height: 64px;
		}

		@keyframes pkw-shimmer {
			from {
				background-position: 100% 0;
			}

			to {
				background-position: 0 0;
			}
		}

		@media (prefers-reduced-motion: reduce) {
			.pkw-skeleton span {
				animation: none;
			}
		}
	`,
];
