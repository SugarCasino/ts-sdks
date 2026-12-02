// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { mkdtemp, open as openFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import open from 'open';

/**
 * Browsers read the launcher page within moments; removing it early limits what a killed process
 * leaves behind.
 */
export const LAUNCHER_LIFETIME_MS: number = 60_000;

export type BrowserLaunch = {
	/**
	 * Removes the launcher page once the flow no longer needs it. It also runs after
	 * {@link LAUNCHER_LIFETIME_MS}.
	 */
	dispose: () => void;
};

function launcherPage(url: string): string {
	// Escape `<` as a JSON unicode escape so the URL cannot close the script element.
	const target = JSON.stringify(url).replaceAll('<', String.raw`\u003c`);
	return [
		'<!doctype html>',
		'<meta charset="utf-8">',
		'<meta name="referrer" content="no-referrer">',
		'<title>Sugar MCP</title>',
		`<script>location.replace(${target})</script>`,
		'<p>Opening Sugar MCP. Return to your MCP client if this page stays open.</p>',
	].join('\n');
}

/**
 * Opens a URL that carries a local bearer secret without passing it on a command line.
 *
 * Browser launchers receive their target as a process argument, which other local users can read on
 * some systems. The URL is written instead to an owner-only page in a private temporary directory,
 * and the launcher only receives that file path.
 */
export async function openPrivateUrl(url: string): Promise<BrowserLaunch> {
	const directory = await mkdtemp(join(tmpdir(), 'sugar-mcp-'));
	let expiry: NodeJS.Timeout | undefined;
	const dispose = () => {
		clearTimeout(expiry);
		void rm(directory, { recursive: true, force: true }).catch(() => {});
	};
	try {
		const path = join(directory, 'open.html');
		const file = await openFile(path, 'wx', 0o600);
		try {
			await file.writeFile(launcherPage(url));
		} finally {
			await file.close();
		}
		await open(path);
	} catch (error) {
		dispose();
		throw error;
	}
	expiry = setTimeout(dispose, LAUNCHER_LIFETIME_MS).unref();
	return { dispose };
}
