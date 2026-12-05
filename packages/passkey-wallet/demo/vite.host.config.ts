// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { packageSourceAliases } from './vite.config.js';

/** The wallet host, on its own origin: the demo app on port 5173 never holds the key. */
export default defineConfig({
	root: new URL('host', import.meta.url).pathname,
	envDir: new URL('.', import.meta.url).pathname,
	plugins: [react()],
	resolve: { alias: packageSourceAliases },
	server: { port: 5174, strictPort: true },
});
