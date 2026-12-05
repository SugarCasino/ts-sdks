// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { defineConfig } from 'tsdown';

export default defineConfig({
	entry: {
		index: 'src/index.ts',
		'host/index': 'src/host/index.ts',
		'host/react': 'src/host/react.tsx',
	},
	format: 'esm',
	dts: true,
	outDir: 'dist',
	unbundle: true,
	copy: [{ from: 'src/host/style.css', to: 'dist/host' }],
});
