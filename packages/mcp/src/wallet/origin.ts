// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SugarNetwork } from '@sugarcasino/sdk';

export const BRIDGE_WEB_URL_ENV: string = 'SUGAR_MCP_BRIDGE_WEB_URL';

const HOSTED_WEB_ORIGINS: Record<SugarNetwork, string> = {
	mainnet: 'https://mcp.sugar.win',
	testnet: 'https://mcp.testnet.sugar.win',
};

export function assertHostedApprovalSupport(network: SugarNetwork): void {
	const origin = resolveWebOrigin({ network });
	if (Object.values(HOSTED_WEB_ORIGINS).includes(origin)) {
		throw new Error(
			'The hosted approval site supports game transactions only. Use "build" or "dry-run" mode for this action, or configure a compatible approval site.',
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
	const url = new URL(webUrl ?? process.env[BRIDGE_WEB_URL_ENV] ?? HOSTED_WEB_ORIGINS[network]);
	if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) {
		throw new TypeError('Wallet bridge URL must use HTTP or HTTPS and contain no credentials.');
	}
	return url.origin;
}
