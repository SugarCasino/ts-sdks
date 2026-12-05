// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const source = (path: string) => new URL(`../src/${path}`, import.meta.url).pathname;

// Serve the package source so wallet edits reload without a rebuild.
export const packageSourceAliases = [
	{ find: /^@sugarcasino\/passkey-wallet$/u, replacement: source('index.ts') },
	{ find: /^@sugarcasino\/passkey-wallet\/host$/u, replacement: source('host/index.ts') },
	{ find: /^@sugarcasino\/passkey-wallet\/host\/react$/u, replacement: source('host/react.tsx') },
	{
		find: /^@sugarcasino\/passkey-wallet\/host\/style\.css$/u,
		replacement: source('host/style.css'),
	},
];

export default defineConfig({
	plugins: [react()],
	resolve: { alias: packageSourceAliases },
	server: { port: 5173, strictPort: true },
});
