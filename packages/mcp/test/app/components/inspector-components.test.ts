// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { ActionLink } from '../../../src/app/src/components/inspector-components.js';

describe('ActionLink', () => {
	it.each([
		'https://suigar.example/approval?port=1&state=a',
		'http://localhost:5173/approval',
		'http://127.0.0.1:5173/fund-session-wallet',
		'http://[::1]:5173/approval',
	])('renders a link for %s', (href) => {
		expect(ActionLink({ children: 'Open', href })?.props).toMatchObject({ href });
	});

	it.each([
		'javascript:alert(1)',
		'data:text/html,<script>alert(1)</script>',
		'http://example.com/approval',
		'file:///etc/passwd',
		'/approval',
		'not a url',
	])('renders nothing for %s', (href) => {
		expect(ActionLink({ children: 'Open', href })).toBeNull();
	});
});
