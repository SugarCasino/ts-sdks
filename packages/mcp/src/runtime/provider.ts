// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import type { SugarNetwork } from '@sugarcasino/sdk';

const DEFAULT_PROVIDER_URLS: Record<SugarNetwork, string> = {
	mainnet: 'https://fullnode.mainnet.sui.io:443',
	testnet: 'https://fullnode.testnet.sui.io:443',
};

// IPv4 subnets also match IPv4-mapped IPv6 addresses such as ::ffff:127.0.0.1.
const PRIVATE_PROVIDER_ADDRESSES = new BlockList();

for (const [address, prefix] of [
	['0.0.0.0', 8],
	['10.0.0.0', 8],
	['100.64.0.0', 10],
	['127.0.0.0', 8],
	['169.254.0.0', 16],
	['172.16.0.0', 12],
	['192.0.0.0', 24],
	['192.168.0.0', 16],
	['198.18.0.0', 15],
	['224.0.0.0', 4],
	['240.0.0.0', 4],
] as const) {
	PRIVATE_PROVIDER_ADDRESSES.addSubnet(address, prefix, 'ipv4');
}

// `::/96` holds IPv4-compatible addresses such as ::7f00:1, and the translation prefixes embed IPv4 addresses.
for (const [address, prefix] of [
	['::', 96],
	['64:ff9b::', 96],
	['64:ff9b:1::', 48],
	['2002::', 16],
	['fc00::', 7],
	['fe80::', 10],
	['fec0::', 10],
	['ff00::', 8],
] as const) {
	PRIVATE_PROVIDER_ADDRESSES.addSubnet(address, prefix, 'ipv6');
}

export function getProviderUrl({
	network,
	providerUrl,
}: {
	network: SugarNetwork;
	providerUrl?: string | undefined;
}): string {
	if (providerUrl != null) {
		const host = providerHost(providerUrl);
		if (host === 'localhost' || host.endsWith('.localhost') || isPrivateAddress(host)) {
			throw privateProviderError(host);
		}
	}
	return providerUrl ?? DEFAULT_PROVIDER_URLS[network];
}

function providerHost(providerUrl: string): string {
	return new URL(providerUrl).hostname.replaceAll(/^\[|\]$/gu, '').replace(/\.$/u, '');
}

function isPrivateAddress(address: string): boolean {
	const ipVersion = isIP(address);
	return (
		ipVersion !== 0 && PRIVATE_PROVIDER_ADDRESSES.check(address, ipVersion === 4 ? 'ipv4' : 'ipv6')
	);
}

function privateProviderError(host: string): RangeError {
	return new RangeError(
		`Invalid providerUrl: ${host} is a loopback, private or link-local address. Use a public HTTPS Sui gRPC endpoint or omit providerUrl.`,
	);
}

/**
 * Rejects a provider URL whose host name resolves to a private address. shortcut: the gRPC client
 * resolves the name again, so DNS rebinding between the two lookups still passes; pin the resolved
 * address in the transport if that matters.
 */
export async function assertPublicProviderUrl(providerUrl: string): Promise<void> {
	const host = providerHost(providerUrl);
	if (isIP(host) !== 0) {
		getProviderUrl({ network: 'mainnet', providerUrl });
		return;
	}
	let addresses: Array<{ address: string }>;
	try {
		addresses = await lookup(host, { all: true, order: 'verbatim' });
	} catch {
		// A name that does not resolve cannot reach any address either.
		return;
	}
	if (addresses.some(({ address }) => isPrivateAddress(address))) {
		throw privateProviderError(host);
	}
}
