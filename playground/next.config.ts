// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import path from 'node:path';
import type { NextConfig } from 'next';
import { basePath } from './lib/paths';

const nextConfig: NextConfig = {
	output: 'export',
	trailingSlash: true,
	basePath,
	agentRules: false,
	env: { BASE_PATH: basePath },
	images: {
		unoptimized: true,
	},
	turbopack: {
		root: path.resolve(import.meta.dirname, '..'),
	},
	experimental: {
		agentUpgrade: false,
		useTypeScriptCli: true,
	},
};

export default nextConfig;
