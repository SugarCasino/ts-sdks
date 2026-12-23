// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SugarNetwork } from '@sugarcasino/sdk';
import { randomHex, WALLET_STATE_TOKEN_BYTES } from '../utils/crypto.js';
import {
	type BridgeOptions,
	bridgePageUrl,
	createBridgeResult,
	createLoopbackServer,
	hasQueryState,
	isCallback,
	isJson,
	readCallback,
	resolveBridgeOptions,
	respond,
} from './bridge.js';
import { clearCredentials, removeProfile } from './credentials.js';
import { asyncRequestListener, loopbackOrigin } from './loopback.js';

export type LogoutBridge = {
	url: string;
	done: Promise<{ network?: SugarNetwork | undefined; all: boolean }>;
	close: () => void;
};

export async function createLogoutBridge({
	network,
	all,
	webOrigin,
	...bridgeOptions
}: {
	network?: SugarNetwork | undefined;
	all: boolean;
	webOrigin: string;
} & BridgeOptions): Promise<LogoutBridge> {
	const options = resolveBridgeOptions(bridgeOptions);
	const state = randomHex(WALLET_STATE_TOKEN_BYTES);
	const loopback = await createLoopbackServer(webOrigin);
	const { server, port, close, closeAfterResponse } = loopback;
	const { done, resolve, timeout } = createBridgeResult<{
		network?: SugarNetwork | undefined;
		all: boolean;
	}>({
		close,
		timeoutMs: options.timeoutMs,
		expiredMessage: 'Wallet logout expired. Start logout again.',
	});

	server.on(
		'request',
		asyncRequestListener(async (request, response) => {
			if (!loopback.authorize({ request, response })) {
				return;
			}
			const url = new URL(request.url ?? '/', loopbackOrigin(port));
			if (request.method === 'GET' && url.pathname === '/request') {
				if (!hasQueryState({ url, state })) {
					respond({ response, status: 403, body: { error: 'Invalid logout state' } });
					return;
				}
				loopback.disposeLauncher();
				respond({ response, status: 200, body: { network, all } });
				return;
			}
			if (!isCallback({ request, url }) || !isJson(request)) {
				respond({ response, status: 404, body: { error: 'Not found' } });
				return;
			}
			try {
				const payload = await readCallback({ request, maxBodyBytes: options.maxBodyBytes, state });
				if (payload == null) {
					respond({ response, status: 403, body: { error: 'Invalid logout callback' } });
					return;
				}
				if (all) {
					await clearCredentials();
				} else if (network) {
					await removeProfile(network);
				}
				clearTimeout(timeout);
				respond({ response, status: 200, body: { ok: true } });
				resolve({ network, all });
				closeAfterResponse();
			} catch {
				respond({ response, status: 400, body: { error: 'Invalid request' } });
			}
		}),
	);

	const url = bridgePageUrl({ webOrigin, path: '/connection', port, state });
	url.searchParams.set('action', 'logout');
	if (all) {
		url.searchParams.set('all', 'true');
	}
	const bridgeUrl = url.toString();
	await loopback.open({ url: bridgeUrl, shouldOpen: options.open });
	return { url: bridgeUrl, done, close };
}
