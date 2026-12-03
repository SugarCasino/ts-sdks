// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { isValidStructTag, normalizeStructTag, parseStructTag } from '@mysten/sui/utils';
import { optionalOptions } from '@sugarcasino/sdk/utils';
import { resolveDefaultCoinType, type SugarClientBundle } from './client.js';
import type { McpConfig } from './types.js';

const MAX_COIN_SYMBOL_LENGTH = 16;

export function resolveCoinMetadata({
	config,
	coinType,
}: {
	config: McpConfig;
	coinType?: string | undefined;
}) {
	const resolvedCoinType = resolveDefaultCoinType({ config, coinType });
	const coin = Object.values(config.sdk.coins).find(
		(metadata) => metadata.coinType === resolvedCoinType,
	);

	return { coinType: resolvedCoinType, decimals: coin?.decimals };
}

export function coinMetadataForAmount(input: { config: McpConfig; coinType?: string | undefined }) {
	const { coinType, decimals } = resolveCoinMetadata(input);

	if (decimals == null) {
		throw new RangeError(
			`Unable to resolve decimals for coin type ${coinType}. Use a coin type configured in the Sugar extension config under "coins.sui" or "coins.usdc" before using currency-denominated amounts.`,
		);
	}

	return {
		coinType,
		decimals,
	};
}

function coinSymbol(coinType: string): string {
	let name = coinType;
	try {
		name = parseStructTag(coinType).name;
	} catch {
		// Show the raw type, bounded like on-chain symbols.
	}
	return onChainSymbol(name);
}

/** Anyone can publish coin metadata, so keep only a short single-line symbol for tool results. */
function onChainSymbol(symbol: string): string {
	return symbol.replaceAll(/[\p{Cc}\p{Cf}\s]+/gu, '').slice(0, MAX_COIN_SYMBOL_LENGTH);
}

export async function resolveCoinDisplayMetadata({
	coinType,
	bundle,
	lookup = true,
	signal,
}: {
	coinType: string;
	bundle: SugarClientBundle;
	/** Whether an unconfigured coin type may be looked up on-chain. */
	lookup?: boolean | undefined;
	signal?: AbortSignal | undefined;
}): Promise<{ decimals: number | undefined; symbol: string }> {
	const canonicalType = isValidStructTag(coinType) ? normalizeStructTag(coinType) : coinType;
	const configuredCoin = Object.values(bundle.config.sdk.coins).find(
		(coin) => coin.coinType === canonicalType,
	);
	if (configuredCoin) {
		return {
			decimals: configuredCoin.decimals,
			symbol: coinSymbol(coinType),
		};
	}

	if (!lookup) {
		return { decimals: undefined, symbol: coinSymbol(coinType) };
	}
	try {
		const { coinMetadata } = await bundle.client.core.getCoinMetadata({
			coinType,
			...optionalOptions({ signal }),
		});
		if (coinMetadata) {
			return {
				decimals: coinMetadata.decimals,
				symbol: onChainSymbol(coinMetadata.symbol) || coinSymbol(coinType),
			};
		}
	} catch {
		// A missing metadata object should not prevent the wallet from being read.
	}

	return { decimals: undefined, symbol: coinSymbol(coinType) };
}
