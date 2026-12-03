// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { isHttpsUrl } from '../../../src/app/src/lib/url.js';

describe('isHttpsUrl', () => {
	it.each([
		['https://example.com/nft.png', true],
		['http://example.com/nft.png', false],
		['not a url', false],
	])('returns the expected result for %s', (value, expected) => {
		expect(isHttpsUrl(value)).toBe(expected);
	});
});
