// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { build } from 'vite';
import { describe, expect, it } from 'vitest';

describe('Battle bundle', () => {
	it('an application importing only /battle bundles no accessory artwork', async () => {
		const result = await build({
			configFile: false,
			logLevel: 'silent',
			build: {
				write: false,
				rolldownOptions: {
					input: '@sugarcasino/suifrens-display-system/battle',
					preserveEntrySignatures: 'strict',
				},
			},
		});
		expect.assert('output' in result);
		const chunks = result.output.filter((file) => file.type === 'chunk');
		expect(chunks.flatMap((file) => file.exports)).toContain('SuiFrenBattleSprite');
		expect(
			chunks
				.flatMap((file) => file.moduleIds)
				.filter((id) => id.includes('/generated/accessory-assets/')),
		).toStrictEqual([]);
	});
});
