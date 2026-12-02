// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openPrivateUrl } from '../../src/wallet/launch.js';
import { launchedUrl, openBrowser } from '../system-mocks.js';

describe('openPrivateUrl', () => {
	it('keeps a URL containing a closing script tag inside the launcher script', async () => {
		const url = 'https://sugar.test/connection?next=</script><script>alert(1)</script>';
		const launch = await openPrivateUrl(url);
		try {
			const path = openBrowser.mock.lastCall![0];
			const script = /<script>(.*)<\/script>/u.exec(readFileSync(path, 'utf8'))?.[1];
			expect(script).toContain(String.raw`\u003c/script>`);
			expect(script).not.toContain('</script');
			expect(launchedUrl(path)).toBe(url);
		} finally {
			launch.dispose();
		}
	});
});
