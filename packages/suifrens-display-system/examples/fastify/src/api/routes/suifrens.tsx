// Adapted by Sugar from the SuiFrens Display System by Mysten Labs.
// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0

import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { bcs } from '@mysten/sui/bcs';
import { ObjectError } from '@mysten/sui/client';
import type { FastifyPluginCallback } from 'fastify';
import { renderToStaticMarkup } from 'react-dom/server';
import { Type } from 'typebox';
import { SuiFrenImage } from '@sugarcasino/suifrens-display-system/embed';
import { getSuiFrenAttributesAndAccessories } from '../client/sui-client.js';
import { IMAGE_LOGO_SCHEMA, renderImageLogo } from '../lib/image-logo.js';
import { type RenderRouteOptions, sendRenderBusy } from '../lib/render-capacity.js';
import { renderImage } from '../lib/render-image.js';

function parseObjectId(value: string) {
	// The SDK's address codec accepts a bare prefix as zero.
	if (value === '0x' || value === '0X') {
		return null;
	}
	try {
		return bcs.Address.parse(bcs.Address.serialize(value).toBytes());
	} catch {
		return null;
	}
}

export const suifrens: FastifyPluginCallback<RenderRouteOptions> = (
	fastify,
	{ renderCapacity },
	done,
) => {
	for (const format of ['svg', 'png'] as const) {
		fastify.withTypeProvider<TypeBoxTypeProvider>().get(
			`/suifrens/:suifrenId/${format}`,
			{
				schema: {
					params: Type.Object({
						suifrenId: Type.String(),
					}),
					querystring:
						format === 'png'
							? Type.Object({
									width: Type.Optional(Type.Integer({ minimum: 1, maximum: 4096 })),
									logo: IMAGE_LOGO_SCHEMA,
									shadow: Type.Optional(Type.Boolean({ default: true })),
								})
							: Type.Object({
									logo: IMAGE_LOGO_SCHEMA,
									shadow: Type.Optional(Type.Boolean({ default: true })),
								}),
					response: {
						200:
							format === 'svg'
								? Type.String()
								: Type.Unsafe<Buffer>({ type: 'string', contentMediaType: 'image/png' }),
						404: Type.Null(),
						500: Type.Null(),
					},
				},
			},
			async (request, reply) => {
				const suifrenId = parseObjectId(request.params.suifrenId);
				if (suifrenId == null) {
					throw Object.assign(new Error('Expected a valid Sui object ID.'), { statusCode: 400 });
				}
				const release = renderCapacity.tryAcquire();
				if (!release) {
					return sendRenderBusy(reply);
				}
				try {
					const { attributes, equippedAccessories } =
						await getSuiFrenAttributesAndAccessories(suifrenId);
					const renderedSvg = renderToStaticMarkup(
						<SuiFrenImage
							attributes={attributes}
							accessories={equippedAccessories}
							logo={renderImageLogo(request.query.logo)}
							shadow={request.query.shadow ?? true}
						/>,
					);
					const image = await renderImage(
						renderedSvg,
						format,
						'width' in request.query && typeof request.query.width === 'number'
							? request.query.width
							: undefined,
					);
					reply.header('Content-Type', image.contentType);
					return await reply.send(image.body);
				} catch (e: unknown) {
					if (e instanceof ObjectError && (e.reason === 'deleted' || e.reason === 'notFound')) {
						return await reply.status(404).send(null);
					}
					request.log.error({ err: e, suifrenId }, 'Failed to render SuiFren');
					return await reply.status(500).send(null);
				} finally {
					release();
				}
			},
		);
	}
	done();
};
