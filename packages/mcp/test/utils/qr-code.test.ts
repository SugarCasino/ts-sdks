// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { encodeQR } from 'qr';
import { describe, expect, it } from 'vitest';
import { createQrCodeDataUrl } from '../../src/utils/qr-code.js';

describe('createQrCodeDataUrl', () => {
	it('uses the QR encoder data-url output with default options', () => {
		const result = createQrCodeDataUrl({ text: '0xabc' });

		expect(result).toBe(
			encodeQR('0xabc', 'data-url', {
				ecc: 'medium',
				border: 2,
				scale: 4,
			}),
		);
	});

	it('passes through QR rendering options', () => {
		const result = createQrCodeDataUrl({
			text: 'sugar',
			options: {
				ecc: 'high',
				border: 4,
				scale: 6,
			},
		});

		expect(result).toBe(
			encodeQR('sugar', 'data-url', {
				ecc: 'high',
				border: 4,
				scale: 6,
			}),
		);
	});
});
