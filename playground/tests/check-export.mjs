// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { withBasePath } from '../lib/paths.ts';

const output = new URL('../out/', import.meta.url);

/** @param {string} path */
function readExport(path) {
	return readFile(new URL(path, output), 'utf8');
}

void describe('Playground static export', () => {
	void it('links back home from the 404 page with the configured prefix applied once', async () => {
		const html = await readExport('404.html');
		const link = html.match(/<a\b[^>]*>Take me home<\/a>/u)?.[0];
		assert.ok(
			link?.includes(`href="${withBasePath('/')}"`) === true,
			'404 must link to the Playground home',
		);
	});

	void it('links to the exported manifest and both logos from a game page', async () => {
		const html = await readExport('standard/index.html');
		const manifest = html.match(/<link\b[^>]*\brel="manifest"[^>]*>/u)?.[0];
		assert.ok(manifest?.includes(`href="${withBasePath('/manifest.webmanifest')}"`) === true);
		const manifestJson = await readExport('manifest.webmanifest');
		assert.ok(manifestJson.includes(`"start_url":"${withBasePath('/')}"`));

		const images = html.match(/<img\b[^>]*>/gu) ?? [];
		for (const logo of ['icon.svg', 'logo-full.svg']) {
			const path = `/logo/${logo}`;
			assert.ok(
				images.some((image) => image.includes(`src="${withBasePath(path)}"`)),
				path,
			);
			// oxlint-disable-next-line no-await-in-loop -- Check each referenced file with its own path.
			assert.match(await readExport(`logo/${logo}`), /<svg\b/u);
		}
	});
});
