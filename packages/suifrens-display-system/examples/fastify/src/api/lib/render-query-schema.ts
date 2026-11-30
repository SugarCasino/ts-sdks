// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { Type } from 'typebox';
import { IMAGE_LOGO_SCHEMA } from './image-logo.js';

const sharedQuery = {
	logo: IMAGE_LOGO_SCHEMA,
	shadow: Type.Optional(Type.Boolean({ default: true })),
};

export const RENDER_QUERY_SCHEMAS = {
	svg: Type.Object(sharedQuery),
	png: Type.Object({
		width: Type.Optional(Type.Integer({ minimum: 1, maximum: 4096 })),
		...sharedQuery,
	}),
};
