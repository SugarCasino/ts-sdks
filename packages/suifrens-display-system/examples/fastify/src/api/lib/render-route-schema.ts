// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Type } from 'typebox';
import { IMAGE_LOGO_SCHEMA } from './image-logo.js';

const SHARED_QUERY = {
	logo: IMAGE_LOGO_SCHEMA,
	shadow: Type.Optional(Type.Boolean({ default: true })),
};

const ERROR_RESPONSES = {
	404: Type.Null(),
	500: Type.Null(),
	503: Type.Object({ message: Type.String() }),
};

export const RENDER_ROUTE_SCHEMAS = {
	svg: {
		querystring: Type.Object(SHARED_QUERY),
		response: { 200: Type.String(), ...ERROR_RESPONSES },
	},
	png: {
		querystring: Type.Object({
			width: Type.Optional(Type.Integer({ minimum: 1, maximum: 4096 })),
			...SHARED_QUERY,
		}),
		response: {
			200: Type.Unsafe<Buffer>({ type: 'string', contentMediaType: 'image/png' }),
			...ERROR_RESPONSES,
		},
	},
};
