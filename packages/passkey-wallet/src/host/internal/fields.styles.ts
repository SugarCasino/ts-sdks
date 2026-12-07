// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { css } from 'lit';

/** Styles of the folding entries and their fields. */
export const fieldStyles = css`
	.pkw-rows .pkw-entry {
		flex-direction: column;
		align-items: stretch;
		gap: 6px;
	}

	.pkw-entry .pkw-fold {
		color: var(--_pkw-muted);
	}

	.pkw-entry details[open] > .pkw-fold {
		margin-bottom: 6px;
	}

	.pkw-fields {
		display: grid;
		margin: 0;
		gap: 4px 16px;
		grid-template-columns: auto minmax(0, 1fr);
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}

	.pkw-fields dt {
		color: var(--_pkw-muted);
	}

	.pkw-fields dd {
		margin: 0;
		overflow-wrap: anywhere;
		text-align: right;
	}

	.pkw-address {
		color: var(--_pkw-muted);
	}
`;
