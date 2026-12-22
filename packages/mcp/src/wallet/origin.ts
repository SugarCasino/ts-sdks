// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SugarNetwork } from '@sugarcasino/sdk';

export const BRIDGE_WEB_URL_ENV: string = 'SUGAR_MCP_BRIDGE_WEB_URL';

const HOSTED_WEB_ORIGINS: Record<SugarNetwork, string> = {
	mainnet: 'https://mcp.sugar.win',
	testnet: 'https://mcp.testnet.sugar.win',
};

const HOSTED_WEB_HOSTNAMES: ReadonlySet<string> = new Set(
	Object.values(HOSTED_WEB_ORIGINS).map((origin) => new URL(origin).hostname),
);

export function assertHostedApprovalSupport(network: SugarNetwork): void {
	// Compare host names so another scheme, port or a trailing dot cannot point at the hosted site unnoticed.
	const hostname = new URL(resolveWebOrigin({ network })).hostname.replace(/\.$/u, '');
	if (HOSTED_WEB_HOSTNAMES.has(hostname)) {
		throw new Error(
			'The hosted approval site supports game and play session transactions only. Use "build" or "dry-run" mode for this action, or configure a compatible approval site.',
		);
	}
}

export function resolveWebOrigin({
	network,
	webUrl,
}: {
	network: SugarNetwork;
	webUrl?: string | undefined;
}): string {
	// An empty variable means unset, like an absent one.
	const fromEnv = process.env[BRIDGE_WEB_URL_ENV];
	const configured = fromEnv === '' ? undefined : fromEnv;
	const url = new URL(webUrl ?? configured ?? HOSTED_WEB_ORIGINS[network]);
	if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) {
		throw new TypeError('Wallet bridge URL must use HTTP or HTTPS and contain no credentials.');
	}
	return url.origin;
}
