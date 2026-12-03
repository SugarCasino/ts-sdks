// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { ObjectError } from '@mysten/sui/client';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildServer } from '../../../src/api/app.js';
import {
	ACCESSORIES_KEY_TYPE,
	ACCESSORY_TYPE,
	BULLSHARK_TYPE,
	CAPY_TYPE,
	SUIFREN_TYPE,
} from '../../../src/api/lib/config.js';
import * as imageRenderer from '../../../src/api/lib/render-image.js';
import { Accessory, SuiFren } from '../../../src/api/lib/suifren-bcs.js';
import { client } from '../../helpers/sui-client.js';

const IMAGE_EXPECTATIONS = { svg: expectSvgResponse, png: expectPngResponse };

const INVALID_OPTIONS = ['logo', 'shadow'].flatMap((option) =>
	[
		...(option === 'logo' ? ['true', 'false', 'sui&logo=sugar'] : []),
		'invalid',
		'',
		'0',
		'1',
		`true&${option}=false`,
	].map((value) => [option, value]),
);

vi.mock('@mysten/sui/grpc', async () => (await import('../../helpers/sui-client.js')).grpcMock);

beforeEach(() => {
	vi.resetAllMocks();
});

async function expectPng(buffer: Buffer, width = 1024) {
	expect(buffer.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
	const image = sharp(buffer);
	const metadata = await image.metadata();
	expect(metadata.format).toBe('png');
	expect(metadata.width).toBe(width);
	expect(metadata.height).toBeGreaterThan(0);
	expect(metadata.hasAlpha).toBe(true);
	const stats = await image.stats();
	const alpha = stats.channels[3];
	expect(alpha?.min).toBe(0);
	expect(alpha?.max).toBe(255);
}

async function expectFormatOptions(format: 'svg' | 'png', app: FastifyInstance, bareImage: Buffer) {
	if (format === 'png') {
		await expectEquippedPng(app, bareImage);
		await expectResizedPng(app, '/suifrens/0x1/png');
	}
}

function expectSvgResponse(image: { headers: Record<string, unknown>; body: string }) {
	expect(image.headers['content-type']).toContain('image/svg+xml');
	expect(image.body.startsWith('<svg')).toBe(true);
}

async function expectPngResponse(image: { headers: Record<string, unknown>; rawPayload: Buffer }) {
	expect(image.headers['content-type']).toBe('image/png');
	await expectPng(image.rawPayload);
}

async function expectEquippedPng(app: FastifyInstance, bareImage: Buffer) {
	client.listDynamicFields.mockResolvedValue({
		dynamicFields: [{ name: { type: ACCESSORIES_KEY_TYPE, bcs: new Uint8Array([1]) } }],
		cursor: null,
		hasNextPage: false,
	});
	client.getDynamicObjectField.mockResolvedValue({
		object: {
			type: ACCESSORY_TYPE,
			content: Accessory.serialize({ id: '0x2', name: 'baseball cap', type: 'hat' }).toBytes(),
		},
	});
	const equipped = await app.inject('/suifrens/0x1/png');
	expect(equipped.statusCode).toBe(200);
	await expectPng(equipped.rawPayload);
	expect(equipped.rawPayload.equals(bareImage)).toBe(false);
	const conversion = vi
		.spyOn(imageRenderer, 'renderImage')
		.mockRejectedValueOnce(new Error('private conversion detail'));
	const failedConversion = await app.inject('/suifrens/0x1/png');
	expect(failedConversion.statusCode).toBe(500);
	expect(failedConversion.body).not.toContain('private');
	conversion.mockRestore();
}

async function expectResizedPng(app: FastifyInstance, url: string) {
	const original = await app.inject(url);
	const originalMetadata = await sharp(original.rawPayload).metadata();
	const resized = await app.inject(`${url}?width=256`);
	expect(resized.headers['content-type']).toBe('image/png');
	await expectPng(resized.rawPayload, 256);
	const resizedMetadata = await sharp(resized.rawPayload).metadata();
	expect(resizedMetadata.height).toBe(
		Math.round((originalMetadata.height * 256) / originalMetadata.width),
	);
	return resized;
}

async function expectOptionVariants(
	app: FastifyInstance,
	url: string,
	option: 'shadow',
	defaultValue: boolean,
) {
	const original = await app.inject(url);
	const enabled = await app.inject(`${url}?${option}=true`);
	const disabled = await app.inject(`${url}?${option}=false`);
	expect(enabled.statusCode).toBe(200);
	expect(disabled.statusCode).toBe(200);
	expect(enabled.rawPayload.equals(disabled.rawPayload)).toBe(false);
	expect(original.rawPayload).toEqual(defaultValue ? enabled.rawPayload : disabled.rawPayload);
}

async function expectLogoVariants(app: FastifyInstance, url: string) {
	const original = await app.inject(url);
	const sui = await app.inject(`${url}?logo=sui`);
	const sugar = await app.inject(`${url}?logo=sugar`);
	expect(original.statusCode).toBe(200);
	expect(sui.statusCode).toBe(200);
	expect(sugar.statusCode).toBe(200);
	expect(original.rawPayload.equals(sui.rawPayload)).toBe(false);
	expect(original.rawPayload.equals(sugar.rawPayload)).toBe(false);
	expect(sui.rawPayload.equals(sugar.rawPayload)).toBe(false);
	const expectImageResponse = url.endsWith('/svg') ? expectSvgResponse : expectPngResponse;
	await expectImageResponse(sui);
	await expectImageResponse(sugar);
}

describe('Fastify image routes', () => {
	it.each(['svg', 'png'] as const)(
		'serves health and %s images and handles missing accessories',
		async (format) => {
			const app = buildServer({ logger: false });
			try {
				expect((await app.inject('/')).json()).toEqual({ ok: true });
				const image = await app.inject(`/accessories/soccer%20team%20shirt/${format}`);
				expect(image.statusCode).toBe(200);
				await IMAGE_EXPECTATIONS[format](image);
				expect((await app.inject(`/accessories/missing/${format}`)).statusCode).toBe(404);
				const cors = await app.inject({
					method: 'OPTIONS',
					url: '/',
					headers: {
						origin: 'https://example.com',
						'access-control-request-method': 'GET',
					},
				});
				expect(cors.statusCode).toBe(204);
				expect(cors.headers['access-control-allow-origin']).toBe('*');
			} finally {
				await app.close();
			}
		},
	);

	it.each([
		[CAPY_TYPE, 'ear1', 'svg'],
		[BULLSHARK_TYPE, 'classic', 'svg'],
		[CAPY_TYPE, 'ear1', 'png'],
		[BULLSHARK_TYPE, 'classic', 'png'],
	] as const)(
		'renders %s with %s in %s and handles upstream failures',
		async (species, trait, format) => {
			const app = buildServer({ logger: false });
			client.getObject.mockResolvedValue({
				object: {
					type: `${SUIFREN_TYPE}<${species}>`,
					content: SuiFren.serialize({
						id: '0x1',
						generation: 1,
						birthdate: 1700000000000,
						cohort: 42,
						genes: [24, 8],
						attributes: ['basic', '6fbbee', 'e6fbff', 'happy', trait],
						birth_location: 'Sui',
					}).toBytes(),
				},
			});
			client.listDynamicFields.mockResolvedValue({
				dynamicFields: [],
				cursor: null,
				hasNextPage: false,
			});
			try {
				const image = await app.inject(`/suifrens/0x1/${format}`);
				expect(image.statusCode).toBe(200);
				await IMAGE_EXPECTATIONS[format](image);
				await expectLogoVariants(app, `/suifrens/0x1/${format}`);
				await expectOptionVariants(app, `/suifrens/0x1/${format}`, 'shadow', true);
				expect(client.getObject).toHaveBeenCalledWith({
					objectId: `0x${'1'.padStart(64, '0')}`,
					include: { content: true },
				});
				await expectFormatOptions(format, app, image.rawPayload);

				client.getObject.mockResolvedValueOnce({
					object: { type: `${SUIFREN_TYPE}<${species}>`, content: new Uint8Array([1]) },
				});
				expect((await app.inject(`/suifrens/0x1/${format}`)).statusCode).toBe(500);
				client.getObject.mockRejectedValue(
					new ObjectError('NOT_FOUND', 'missing', { reason: 'notFound' }),
				);
				expect((await app.inject(`/suifrens/0x1/${format}`)).statusCode).toBe(404);
				client.getObject.mockRejectedValue(new Error('private upstream detail'));
				const failed = await app.inject(`/suifrens/0x1/${format}`);
				expect(failed.statusCode).toBe(500);
				expect(failed.body).not.toContain('private upstream detail');
			} finally {
				await app.close();
			}
		},
	);

	it.each(['svg', 'png'])('validates and normalizes SuiFren IDs for %s', async (format) => {
		const app = buildServer({ logger: false });
		const rendering = vi.spyOn(imageRenderer, 'renderImage');
		try {
			const invalidIds = ['0x', '0X', '0xg', '0x1%20', '0x1%0A', `0x${'1'.repeat(65)}`];
			const rejected = await Promise.all(
				invalidIds.map((id) => app.inject(`/suifrens/${id}/${format}`)),
			);
			for (const response of rejected) {
				expect(response.statusCode).toBe(400);
				expect(response.json()).toMatchObject({ message: 'Expected a valid Sui object ID.' });
			}
			expect(client.getObject).not.toHaveBeenCalled();
			expect(rendering).not.toHaveBeenCalled();

			client.getObject.mockRejectedValue(
				new ObjectError('NOT_FOUND', 'missing', { reason: 'notFound' }),
			);
			const acceptedIds = ['0XA', 'a', 'a'.padStart(64, '0')];
			const responses = await Promise.all(
				acceptedIds.map((id) => app.inject(`/suifrens/${id}/${format}`)),
			);
			expect(responses.map((response) => response.statusCode)).toEqual([404, 404, 404]);
			expect(client.getObject.mock.calls).toEqual(
				acceptedIds.map(() => [
					{
						objectId: `0x${'a'.padStart(64, '0')}`,
						include: { content: true },
					},
				]),
			);
		} finally {
			await app.close();
		}
	});

	it('shares render capacity across routes and recovers after render failures', async () => {
		const app = buildServer({ logger: false });
		const pendingObject = Promise.withResolvers<never>();
		const pendingImage = Promise.withResolvers<never>();
		const rendering = vi
			.spyOn(imageRenderer, 'renderImage')
			.mockReturnValueOnce(pendingImage.promise);
		client.getObject.mockReturnValue(pendingObject.promise);
		const active = Promise.all(
			[
				'/suifrens/0x1/svg',
				'/suifrens/0x2/png',
				'/suifrens/0x3/svg',
				'/accessories/soccer%20team%20shirt/png',
			].map((url) => app.inject(url)),
		);
		try {
			await vi.waitFor(() => {
				expect(client.getObject).toHaveBeenCalledTimes(3);
				expect(rendering).toHaveBeenCalledTimes(1);
			});
			const excess = await Promise.all([
				app.inject('/suifrens/0x4/png'),
				app.inject('/accessories/soccer%20team%20shirt/svg'),
			]);
			for (const response of excess) {
				expect(response.statusCode).toBe(503);
				expect(response.headers['retry-after']).toBe('1');
				expect(response.json()).toEqual({ message: 'Image renderer is busy.' });
			}
			expect(client.getObject).toHaveBeenCalledTimes(3);
			expect(rendering).toHaveBeenCalledTimes(1);
			expect((await app.inject('/')).statusCode).toBe(200);
		} finally {
			pendingObject.reject(new ObjectError('NOT_FOUND', 'missing', { reason: 'notFound' }));
			pendingImage.reject(new Error('conversion failed'));
			try {
				expect((await active).map((response) => response.statusCode)).toEqual([404, 404, 404, 500]);
				const recovered = await app.inject('/accessories/soccer%20team%20shirt/svg');
				expect(recovered.statusCode).toBe(200);
			} finally {
				await app.close();
			}
		}
	});

	it.each(['/accessories/soccer%20team%20shirt/png'])(
		'returns a safe error when PNG conversion fails for %s',
		async (url) => {
			const app = buildServer({ logger: false });
			const conversion = vi
				.spyOn(imageRenderer, 'renderImage')
				.mockRejectedValueOnce(new Error('private conversion detail'));
			try {
				const response = await app.inject(url);
				expect(response.statusCode).toBe(500);
				expect(response.body).not.toContain('private');
				expect(conversion).toHaveBeenCalledOnce();
			} finally {
				await app.close();
			}
		},
	);

	it('renders an accessory PNG at the requested width', async () => {
		const app = buildServer({ logger: false });
		try {
			const response = await expectResizedPng(app, '/accessories/soccer%20team%20shirt/png');
			expect(response.statusCode).toBe(200);
		} finally {
			await app.close();
		}
	});

	it.each(['0', '-1', '4097', '1.5', 'abc', '', '512&width=256'])(
		'rejects invalid PNG width %s before reading or rendering',
		async (width) => {
			const app = buildServer({ logger: false });
			const rendering = vi.spyOn(imageRenderer, 'renderImage');
			try {
				const suifren = await app.inject(`/suifrens/0x1/png?width=${width}`);
				const accessory = await app.inject(`/accessories/soccer%20team%20shirt/png?width=${width}`);
				expect(suifren.statusCode).toBe(400);
				expect(accessory.statusCode).toBe(400);
				expect(client.getObject).not.toHaveBeenCalled();
				expect(rendering).not.toHaveBeenCalled();
			} finally {
				await app.close();
			}
		},
	);

	it.each([
		['svg', 'shadow', true],
		['png', 'shadow', true],
	] as const)('toggles accessory %s %s', async (format, option, defaultValue) => {
		const app = buildServer({ logger: false });
		try {
			await expectOptionVariants(
				app,
				`/accessories/soccer%20team%20shirt/${format}`,
				option,
				defaultValue,
			);
			const image = await app.inject(
				`/accessories/soccer%20team%20shirt/${format}?${option}=false`,
			);
			expect(image.statusCode).toBe(200);
		} finally {
			await app.close();
		}
	});

	it('combines PNG width, logo and shadow selection', async () => {
		const app = buildServer({ logger: false });
		try {
			const withLogo = await app.inject(
				'/accessories/soccer%20team%20shirt/png?width=256&logo=sugar&shadow=false',
			);
			const withoutLogo = await app.inject(
				'/accessories/soccer%20team%20shirt/png?width=256&shadow=false',
			);
			expect(withLogo.statusCode).toBe(200);
			expect(withoutLogo.statusCode).toBe(200);
			await expectPng(withLogo.rawPayload, 256);
			await expectPng(withoutLogo.rawPayload, 256);
			expect(withLogo.rawPayload.equals(withoutLogo.rawPayload)).toBe(false);
		} finally {
			await app.close();
		}
	});

	it.each(INVALID_OPTIONS)(
		'rejects invalid %s value %s before reading or rendering',
		async (option, value) => {
			const app = buildServer({ logger: false });
			const rendering = vi.spyOn(imageRenderer, 'renderImage');
			try {
				const responses = await Promise.all(
					['svg', 'png'].flatMap((format) => [
						app.inject(`/suifrens/0x1/${format}?${option}=${value}`),
						app.inject(`/accessories/soccer%20team%20shirt/${format}?${option}=${value}`),
					]),
				);
				for (const response of responses) {
					expect(response.statusCode).toBe(400);
				}
				expect(client.getObject).not.toHaveBeenCalled();
				expect(rendering).not.toHaveBeenCalled();
			} finally {
				await app.close();
			}
		},
	);

	it.each(['svg', 'png'] as const)(
		'selects a Sui or Sugar logo for accessory %s output',
		async (format) => {
			const app = buildServer({ logger: false });
			try {
				await expectLogoVariants(app, `/accessories/soccer%20team%20shirt/${format}`);
				expect(client.getObject).not.toHaveBeenCalled();
			} finally {
				await app.close();
			}
		},
	);

	it.each(['sui', 'sugar'] as const)(
		'embeds the selected %s mark in standalone SVG output',
		async (logo) => {
			const app = buildServer({ logger: false });
			try {
				const original = await app.inject('/accessories/soccer%20team%20shirt/svg');
				const selected = await app.inject(`/accessories/soccer%20team%20shirt/svg?logo=${logo}`);
				expect(original.body).not.toContain('data-image-logo');
				expect(selected.body).toContain(`data-image-logo="${logo}"`);
				expect(selected.body).not.toContain('data:image/svg+xml;base64,');
				expect(selected.body.includes('viewBox="0 0 210 211"')).toBe(logo === 'sugar');
			} finally {
				await app.close();
			}
		},
	);
});
