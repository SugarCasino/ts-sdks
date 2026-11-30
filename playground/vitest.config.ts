// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
	oxc: { jsx: { runtime: 'automatic' } },
	test: { environment: 'happy-dom', restoreMocks: true },
});
