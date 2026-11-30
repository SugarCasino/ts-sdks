// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { defineConfig } from 'vite';
import { basePath } from './lib/paths.ts';

export default defineConfig({
	appType: 'mpa',
	base: basePath || '/',
});
