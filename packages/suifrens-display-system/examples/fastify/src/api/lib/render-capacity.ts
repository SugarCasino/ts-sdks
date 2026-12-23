// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { FastifyReply } from 'fastify';

export type RenderRouteOptions = { renderCapacity: ReturnType<typeof createRenderCapacity> };

const MAX_ACTIVE_RENDERS = 4;

export function createRenderCapacity() {
	let active = 0;
	return {
		tryAcquire() {
			if (active >= MAX_ACTIVE_RENDERS) {
				return null;
			}
			active++;
			return () => {
				active--;
			};
		},
	};
}

export function sendRenderBusy(reply: FastifyReply) {
	return reply.header('Retry-After', '1').status(503).send({ message: 'Image renderer is busy.' });
}
