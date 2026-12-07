// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { css } from 'lit';

/** Browser defaults that every element of the wallet drops. */
export const resetStyles = css`
	:host {
		display: block;
	}

	:host,
	*,
	*::before,
	*::after {
		box-sizing: border-box;
		-webkit-font-smoothing: antialiased;
	}

	button {
		margin: 0;
		padding: 0;
		border: 0;
		appearance: none;
		background-color: transparent;
		color: inherit;
		font: inherit;
		letter-spacing: inherit;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	p,
	h1,
	h2,
	h3 {
		margin: 0;
		font-size: inherit;
		font-weight: inherit;
	}
`;
