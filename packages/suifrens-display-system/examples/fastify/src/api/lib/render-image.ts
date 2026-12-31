// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import sharp from 'sharp';

export async function renderImage({
	svg,
	format,
	query,
}: {
	svg: string;
	format: 'svg' | 'png';
	query: object;
}) {
	if (format === 'svg') {
		return { contentType: 'image/svg+xml', body: svg };
	}
	const width = 'width' in query && typeof query.width === 'number' ? query.width : 1024;
	const body = await sharp(Buffer.from(svg)).resize({ width }).png().toBuffer();
	return { contentType: 'image/png', body };
}
