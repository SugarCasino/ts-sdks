// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0
// Adapted by Sugar from the SuiFrens Display System by Mysten Labs.

import { readFileSync } from 'node:fs';
import { defineMain } from '@storybook/react-vite/node';
import { getReleaseVersions, withReleaseFilters } from './release-tags.js';

const CHANGELOG = readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8');
const RELEASES = getReleaseVersions(CHANGELOG);

export default defineMain({
	staticDirs: ['../public'],
	stories: ['../src/**/*.stories.@(js|jsx|mjs|ts|tsx)'],
	experimental_indexers: (indexers = []) =>
		indexers.map((indexer) => ({
			...indexer,
			async createIndex(file, options) {
				const entries = await indexer.createIndex(file, options);
				return entries.map((entry) => ({
					...entry,
					tags: withReleaseFilters({ tags: entry.tags ?? [], releases: RELEASES }),
				}));
			},
		})),
	addons: [
		'@storybook/addon-links',
		'@storybook/addon-docs',
		'@storybook/addon-vitest',
		'@storybook/addon-a11y',
		'storybook-addon-tag-badges',
	],
	framework: '@storybook/react-vite',
	storySorts: [
		{
			order: [
				'Suifrens',
				[
					'Onboarding',
					'Characters',
					'Accessories',
					['Catalogue', '*', 'Kits'],
					'*',
					'Playground',
					['Sandbox'],
				],
			],
		},
	],
});
