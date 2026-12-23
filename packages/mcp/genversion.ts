// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { readFile, writeFile } from 'node:fs/promises';

const packageJsonPath = new URL('./package.json', import.meta.url);
// Antigravity loads plugin MCP servers from mcp_config.json.
const antigravityMcpConfigPath = new URL('./plugin/mcp_config.json', import.meta.url);
const mcpConfigPath = new URL('./plugin/.mcp.json', import.meta.url);
const serverManifestPath = new URL('./server.json', import.meta.url);
const sourceVersionPath = new URL('./src/version.ts', import.meta.url);

const readmePaths = [
	new URL('./README.md', import.meta.url),
	new URL('../../README.md', import.meta.url),
];

const pluginManifestPaths = [
	new URL('./plugin/plugin.json', import.meta.url),
	new URL('./plugin/.claude-plugin/plugin.json', import.meta.url),
	new URL('./plugin/.codex-plugin/plugin.json', import.meta.url),
	new URL('./plugin/.cursor-plugin/plugin.json', import.meta.url),
];

const packageJson: unknown = JSON.parse(await readFile(packageJsonPath, 'utf8'));

if (
	packageJson == null ||
	typeof packageJson !== 'object' ||
	!('version' in packageJson) ||
	typeof packageJson.version !== 'string' ||
	!('homepage' in packageJson) ||
	typeof packageJson.homepage !== 'string'
) {
	throw new TypeError('Missing package version or homepage.');
}

const versionPattern = /^(\s*"version"\s*:\s*")[^"]+(")/gmu;
// Server and plugin listings link to the package homepage.
const websitePattern = /^(\s*"(?:websiteUrl|websiteURL|homepage)"\s*:\s*")[^"]+(")/gmu;
const mcpPackagePattern = /("@sugarcasino\/mcp)(?:@[^"]+)?(")/u;
const readmePackagePattern = /(@sugarcasino\/mcp@)\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]*[0-9A-Za-z])?/gu;

const serverPackageVersionPattern =
	/("identifier"\s*:\s*"@sugarcasino\/mcp"\s*,\s*"version"\s*:\s*")[^"]+(")/u;

async function replaceInFile({
	filePath,
	pattern,
	replacement,
	expectedContent,
}: {
	filePath: URL;
	pattern: RegExp;
	replacement: string;
	expectedContent: string;
}): Promise<void> {
	const source = await readFile(filePath, 'utf8');
	const nextSource = source.replace(pattern, replacement);

	if (nextSource === source && !pattern.test(source)) {
		throw new Error(`Missing ${expectedContent} in ${filePath.pathname}`);
	}

	if (nextSource !== source) {
		await writeFile(filePath, nextSource);
	}
}

const versionReplacement = `$1${packageJson.version}$2`;
const websiteReplacement = `$1${packageJson.homepage}$2`;

await Promise.all(
	[
		serverManifestPath,
		new URL('./plugin/plugin.json', import.meta.url),
		new URL('./plugin/.codex-plugin/plugin.json', import.meta.url),
	].map((manifestPath) =>
		replaceInFile({
			filePath: manifestPath,
			pattern: websitePattern,
			replacement: websiteReplacement,
			expectedContent: 'the website URL',
		}),
	),
);

await Promise.all(
	pluginManifestPaths.map((manifestPath) =>
		replaceInFile({
			filePath: manifestPath,
			pattern: versionPattern,
			replacement: versionReplacement,
			expectedContent: 'the "version" field',
		}),
	),
);

const readmeReplacement = `$1${packageJson.version}`;

await Promise.all(
	readmePaths.map((readmePath) =>
		replaceInFile({
			filePath: readmePath,
			pattern: readmePackagePattern,
			replacement: readmeReplacement,
			expectedContent: 'an exact "@sugarcasino/mcp" version',
		}),
	),
);

await replaceInFile({
	filePath: mcpConfigPath,
	pattern: mcpPackagePattern,
	replacement: `$1@${packageJson.version}$2`,
	expectedContent: 'the "@sugarcasino/mcp" package specifier',
});

await replaceInFile({
	filePath: serverManifestPath,
	pattern: versionPattern,
	replacement: `$1${packageJson.version}$2`,
	expectedContent: 'the "version" field',
});

await replaceInFile({
	filePath: serverManifestPath,
	pattern: serverPackageVersionPattern,
	replacement: `$1${packageJson.version}$2`,
	expectedContent: 'the "@sugarcasino/mcp" package version',
});

await replaceInFile({
	filePath: antigravityMcpConfigPath,
	pattern: mcpPackagePattern,
	replacement: `$1@${packageJson.version}$2`,
	expectedContent: 'the "@sugarcasino/mcp" package specifier',
});

await replaceInFile({
	filePath: sourceVersionPath,
	pattern: /(export const VERSION = ')[^']+(';)/u,
	replacement: `$1${packageJson.version}$2`,
	expectedContent: 'the "VERSION" export',
});
