// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { css } from 'lit';

/** Text and panels that every screen of the wallet uses. */
export const baseStyles = css`
	.pkw-title {
		font-size: 22px;
		font-weight: 700;
		line-height: 1.25;
	}

	.pkw-text {
		color: var(--_pkw-muted);
	}

	.pkw-notice {
		padding: 10px 12px;
		border-radius: 12px;
		background: color-mix(in srgb, var(--_pkw-warning) 12%, transparent);
		color: var(--_pkw-warning);
		font-size: 13px;
	}

	.pkw-error {
		padding: 10px 12px;
		border-radius: 12px;
		background: var(--_pkw-danger-surface);
		color: var(--_pkw-danger);
		font-size: 14px;
	}

	.pkw-panel {
		flex: none;
		overflow: hidden;
		border-radius: 16px;
		background: var(--_pkw-panel);
	}

	.pkw-panel-head {
		padding: 14px 16px;
		background: var(--_pkw-panel-head);
		font-size: 15px;
		font-weight: 500;
	}

	.pkw-rows li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 12px 16px;
		gap: 12px;
		font-size: 14px;
	}

	.pkw-rows li + li {
		border-top: 1px solid var(--_pkw-border);
	}

	/* Summary of a <details>, with a chevron drawn in CSS, so a strict img-src needs nothing more. */
	.pkw-fold {
		display: flex;
		align-items: center;
		justify-content: space-between;
		cursor: pointer;
		list-style: none;
	}

	.pkw-fold::-webkit-details-marker {
		display: none;
	}

	.pkw-fold::after {
		width: 8px;
		height: 8px;
		margin-right: 4px;
		border-right: 2px solid var(--_pkw-muted);
		border-bottom: 2px solid var(--_pkw-muted);
		content: '';
		transform: rotate(-45deg);
		transition: transform 120ms ease;
	}

	details[open] > .pkw-fold::after {
		transform: rotate(45deg);
	}

	@media (prefers-reduced-motion: reduce) {
		.pkw-fold::after {
			transition: none;
		}
	}
`;
