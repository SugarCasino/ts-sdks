// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SugarNetwork } from '@sugarcasino/sdk';
import { randomHex, WALLET_STATE_TOKEN_BYTES } from '../utils/crypto.js';
import { normalizeWalletAddress } from '../utils/validation.js';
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
import { saveProfile, type WalletProfile } from './credentials.js';
import { asyncRequestListener, loopbackOrigin } from './loopback.js';

export type LoginBridge = {
	url: string;
	done: Promise<WalletProfile>;
	close: () => void;
};

export async function createLoginBridge({
	network,
	webOrigin,
	...bridgeOptions
}: {
	network: SugarNetwork;
	webOrigin: string;
} & BridgeOptions): Promise<LoginBridge> {
	const options = resolveBridgeOptions(bridgeOptions);
	const state = randomHex(WALLET_STATE_TOKEN_BYTES);
	const loopback = await createLoopbackServer(webOrigin);
	const { server, port, close, closeAfterResponse } = loopback;
	let preflight = false;
	let completed = false;
	const { done, resolve, timeout } = createBridgeResult<WalletProfile>({
		close,
		timeoutMs: options.timeoutMs,
		expiredMessage: 'Wallet login expired. Start login again.',
	});

	server.on(
		'request',
		asyncRequestListener(async (request, response) => {
			if (!loopback.authorize({ request, response })) {
				return;
			}
			if (completed) {
				respond({ response, status: 410, body: { error: 'Login already completed' } });
				return;
			}
			const url = new URL(request.url ?? '/', loopbackOrigin(port));
			if (request.method === 'GET' && url.pathname === '/handshake') {
				if (!hasQueryState({ url, state })) {
					respond({ response, status: 403, body: { ok: false, error: 'Invalid pairing state' } });
					return;
				}
				preflight = true;
				loopback.disposeLauncher();
				respond({ response, status: 200, body: { ok: true, network } });
				return;
			}
			if (!isCallback({ request, url })) {
				respond({ response, status: 404, body: { error: 'Not found' } });
				return;
			}
			if (!isJson(request)) {
				respond({ response, status: 415, body: { error: 'Expected JSON' } });
				return;
			}
			try {
				const payload = await readCallback({ request, maxBodyBytes: options.maxBodyBytes, state });
				if (payload == null) {
					respond({ response, status: 403, body: { error: 'Invalid pairing state' } });
					return;
				}
				const address = normalizeWalletAddress(payload['address']);
				if (
					!preflight ||
					address == null ||
					(payload['walletType'] !== 'wallet' && payload['walletType'] !== 'zklogin')
				) {
					respond({ response, status: 400, body: { error: 'Invalid wallet callback' } });
					return;
				}
				preflight = false;
				// Claim the login before saving so a concurrent handshake cannot save a second profile.
				completed = true;
				const profile: WalletProfile = {
					address,
					walletType: payload['walletType'],
					frontendOrigin: webOrigin,
					connectedAt: new Date().toISOString(),
				};
				await saveProfile({ network, profile });
				clearTimeout(timeout);
				respond({ response, status: 200, body: { ok: true } });
				resolve(profile);
				closeAfterResponse();
			} catch {
				completed = false;
				respond({ response, status: 400, body: { error: 'Invalid request' } });
			}
		}),
	);

	const url = bridgePageUrl({ webOrigin, path: '/connection', port, state });
	url.searchParams.set('action', 'login');
	const bridgeUrl = url.toString();
	await loopback.open({ url: bridgeUrl, shouldOpen: options.open });
	return { url: bridgeUrl, done, close };
}
