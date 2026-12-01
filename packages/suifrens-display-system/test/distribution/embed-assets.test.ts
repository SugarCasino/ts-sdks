// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { build } from 'vite';
import { describe, expect, it } from 'vitest';

describe('Embedded renderer bundle', () => {
	it('an application importing only /embed emits no external SVG assets', async () => {
		const result = await build({
			configFile: false,
			logLevel: 'silent',
			build: {
				assetsInlineLimit: 0,
				write: false,
				rolldownOptions: {
					input: '@sugarcasino/suifrens-display-system/embed',
					preserveEntrySignatures: 'strict',
				},
			},
		});
		expect.assert('output' in result);
		const outputs = result.output;
		expect(
			outputs.filter((file) => file.type === 'chunk').flatMap((file) => file.exports),
		).toContain('SuiFrenImage');
		expect(
			outputs.filter((file) => file.fileName.endsWith('.svg')).map((file) => file.fileName),
		).toStrictEqual([]);
	});
});
