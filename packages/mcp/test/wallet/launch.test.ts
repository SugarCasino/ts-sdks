// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { LAUNCHER_LIFETIME_MS, openPrivateUrl } from '../../src/wallet/launch.js';
import { launchedUrl, openBrowser } from '../system-mocks.js';

const SCRIPT_CONTENT_PATTERN = /<script>(.*)<\/script>/u;

describe('openPrivateUrl', () => {
	it('keeps a URL containing a closing script tag inside the launcher script', async () => {
		const url = 'https://sugar.test/connection?next=</script><script>alert(1)</script>';
		const launch = await openPrivateUrl(url);
		try {
			const path = openBrowser.mock.lastCall![0];
			const script = SCRIPT_CONTENT_PATTERN.exec(readFileSync(path, 'utf8'))?.[1];
			expect(script).toContain(String.raw`\u003c/script>`);
			expect(script).not.toContain('</script');
			expect(launchedUrl(path)).toBe(url);
		} finally {
			launch.dispose();
		}
	});

	it('removes the launcher page after its lifetime without an explicit dispose', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		try {
			await openPrivateUrl('https://sugar.test/connection');
			const path = openBrowser.mock.lastCall![0];
			vi.advanceTimersByTime(LAUNCHER_LIFETIME_MS - 1);
			expect(existsSync(path)).toBe(true);
			vi.advanceTimersByTime(1);
			await vi.waitFor(() => {
				expect(existsSync(path)).toBe(false);
			});
		} finally {
			vi.useRealTimers();
		}
	});
});
