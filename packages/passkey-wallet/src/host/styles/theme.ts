// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { css } from 'lit';

/**
 * Colors and fonts. Public --pkw-* variables, set on :root or on the element, override these
 * defaults.
 */
export const themeStyles = css`
	:host {
		--_pkw-accent: var(--pkw-accent, #4da2ff);
		--_pkw-accent-hover: var(--pkw-accent-hover, #298dff);
		--_pkw-on-accent: var(--pkw-on-accent, #030f1c);
		--_pkw-background: var(--pkw-background, #082c57);
		--_pkw-surface: var(--pkw-surface, #0c1b2e);
		--_pkw-surface-raised: var(--pkw-surface-raised, #11273f);
		--_pkw-border: var(--pkw-border, rgb(192 230 255 / 9%));
		--_pkw-text: var(--pkw-text, #f4f9ff);
		--_pkw-muted: var(--pkw-muted, #94a9bf);
		--_pkw-danger: var(--pkw-danger, #ff7a7a);
		--_pkw-danger-surface: var(--pkw-danger-surface, rgb(255 122 122 / 12%));
		--_pkw-warning: var(--pkw-warning, #ffc861);
		--_pkw-positive: var(--pkw-positive, #4fd18b);
		--_pkw-panel: var(--pkw-panel, #11273f);
		--_pkw-panel-head: var(--pkw-panel-head, #0d3466);
		--_pkw-approve: var(--pkw-approve, #47e299);
		--_pkw-approve-hover: var(--pkw-approve-hover, #6be9b0);
		--_pkw-on-approve: var(--pkw-on-approve, #03150c);
		--_pkw-reject: var(--pkw-reject, #0e4078);
		--_pkw-reject-hover: var(--pkw-reject-hover, #13508f);
		--_pkw-on-reject: var(--pkw-on-reject, #f4f9ff);
		--_pkw-radius: var(--pkw-radius, 24px);
		--_pkw-font: var(--pkw-font, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
		--_pkw-mono: var(--pkw-mono, ui-monospace, 'SF Mono', Menlo, Consolas, monospace);

		color-scheme: dark;
	}

	@media (prefers-color-scheme: light) {
		:host {
			--_pkw-background: var(--pkw-background, #d9ebff);
			--_pkw-surface: var(--pkw-surface, #ffffff);
			--_pkw-surface-raised: var(--pkw-surface-raised, #f2f8ff);
			--_pkw-border: var(--pkw-border, #d5e6f5);
			--_pkw-text: var(--pkw-text, #0a1a2b);
			--_pkw-muted: var(--pkw-muted, #5b7084);
			--_pkw-danger: var(--pkw-danger, #d63c3c);
			--_pkw-danger-surface: var(--pkw-danger-surface, #fdeeee);
			--_pkw-warning: var(--pkw-warning, #a86b00);
			--_pkw-positive: var(--pkw-positive, #1d8a52);
			--_pkw-panel: var(--pkw-panel, #f4f9ff);
			--_pkw-panel-head: var(--pkw-panel-head, #e2efff);
			--_pkw-reject: var(--pkw-reject, #cfe4ff);
			--_pkw-reject-hover: var(--pkw-reject-hover, #bcd9ff);
			--_pkw-on-reject: var(--pkw-on-reject, #0a1a2b);

			color-scheme: light;
		}
	}
`;
