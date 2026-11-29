// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { encodeQR, type QrOpts } from 'qr';

const DEFAULT_QR_BORDER_MODULES = 2;
const DEFAULT_QR_SCALE = 4;

export function createQrCodeDataUrl({
	text,
	options = {},
}: {
	text: string;
	options?: QrOpts | undefined;
}): string {
	return encodeQR(text, 'data-url', {
		...options,
		ecc: options.ecc ?? 'medium',
		border: options.border ?? DEFAULT_QR_BORDER_MODULES,
		scale: options.scale ?? DEFAULT_QR_SCALE,
	});
}
