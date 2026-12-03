// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [react()],
	resolve: {
		// Serve the package source so wallet edits reload without a rebuild.
		alias: {
			'@sugarcasino/passkey-wallet': new URL('../src/index.ts', import.meta.url).pathname,
		},
	},
});
