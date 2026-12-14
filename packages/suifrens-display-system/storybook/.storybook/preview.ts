// Adapted by Sugar from the SuiFrens Display System by Mysten Labs.
// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0

import addonA11y from '@storybook/addon-a11y';
import addonDocs from '@storybook/addon-docs';
import addonLinks from '@storybook/addon-links';
import { definePreview } from '@storybook/react-vite';
import { createElement } from 'react';
import * as addonTagBadges from 'storybook-addon-tag-badges/preview';
import { ThemeDocsContainer } from '../src/components/ThemeDocsContainer.js';
import '../src/tailwind.css';

const COLOR_CONTROL_PATTERN: RegExp = /(background|color)$/iu;
const DATE_CONTROL_PATTERN: RegExp = /Date$/iu;

export default definePreview({
	tags: ['autodocs'],
	globalTypes: {
		theme: {
			description: 'Story appearance',
			toolbar: {
				title: 'Theme',
				icon: 'circlehollow',
				items: [
					{ value: 'system', title: 'System' },
					{ value: 'light', title: 'Light' },
					{ value: 'dark', title: 'Dark' },
				],
				dynamicTitle: true,
			},
		},
	},
	initialGlobals: { theme: 'system' },
	decorators: [
		(Story, { globals }) =>
			createElement(
				'div',
				{
					className: 'story-page',
					'data-theme': typeof globals['theme'] === 'string' ? globals['theme'] : undefined,
				},
				createElement(Story),
			),
	],
	parameters: {
		a11y: { test: 'error' },
		docs: { container: ThemeDocsContainer },
		controls: {
			matchers: {
				color: COLOR_CONTROL_PATTERN,
				date: DATE_CONTROL_PATTERN,
			},
		},
	},
	addons: [addonLinks(), addonDocs(), addonA11y(), addonTagBadges],
});
