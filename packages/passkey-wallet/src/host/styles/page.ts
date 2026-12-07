// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

/** Styles of the page around the element, which fills the window. */
export const pageStyles = `:where(html, body) {
	margin: 0;
	background: var(--pkw-background, #082c57);
}

@media (prefers-color-scheme: light) {
	:where(html, body) {
		background: var(--pkw-background, #d9ebff);
	}
}`;
