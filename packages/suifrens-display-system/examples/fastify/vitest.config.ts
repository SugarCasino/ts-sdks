// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		coverage: {
			provider: 'v8',
			include: ['src/**/*.{ts,tsx}'],
			reporter: ['text', 'html', 'lcov'],
		},
		include: ['test/**/*.test.{ts,tsx}'],
		restoreMocks: true,
	},
});
