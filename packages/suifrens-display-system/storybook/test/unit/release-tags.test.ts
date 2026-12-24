// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { getReleaseVersions, withReleaseFilters } from '../../.storybook/release-tags.js';

const releases = ['1.0.0', '1.0.3', '1.1.0'];

describe('Storybook release tags', () => {
	it('filters from the effective introduction version, including after re-adding a tag', () => {
		const tags = ['1.0.0', '!1.0.0', '1.0.3', '!1.0.3', '1.0.3', 'beta', '!beta'];
		expect(withReleaseFilters({ tags, releases })).toEqual(['beta', '!beta', '1.0.3', '1.1.0']);
	});

	it('lists each available release once, in order of introduction', () => {
		expect(withReleaseFilters({ tags: ['autodocs', '1.0.0', '1.0.0'], releases })).toEqual([
			'autodocs',
			...releases,
		]);
		expect(withReleaseFilters({ tags: ['1.0.0', '!1.0.0'], releases })).toEqual([]);
	});

	it.each(['unreleased', 'beta'])('%s excludes the inherited release', (status) => {
		expect(withReleaseFilters({ tags: ['!autodocs', '1.0.0', status], releases })).toEqual([
			'!autodocs',
			status,
		]);
	});

	it('groups prereleases and the final release under one version filter', () => {
		const changelog = '## 0.0.2-beta.0\n## 0.0.1\n## 0.0.1-beta.1\n## 0.0.1-beta.0';
		expect(getReleaseVersions(changelog)).toEqual(['0.0.1', '0.0.2']);
	});
});
