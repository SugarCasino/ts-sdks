// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { isValidStructTag, normalizeStructTag } from '@mysten/sui/utils';
import { optionalOptions } from '@sugarcasino/sdk/utils';
import { onChainSymbol } from '../utils/text.js';
import { parseStructName } from '../utils/type-tag.js';
import { resolveDefaultCoinType, type SugarClientBundle } from './client.js';
import type { McpConfig } from './types.js';

export function resolveCoinMetadata({
	config,
	coinType,
}: {
	config: McpConfig;
	coinType?: string | undefined;
}) {
	const resolvedCoinType = resolveDefaultCoinType({ config, coinType });
	const coin = findConfiguredCoin({ config, coinType: resolvedCoinType });

	return { coinType: resolvedCoinType, decimals: coin?.decimals };
}

/** The configured coin with exactly this coin type; callers normalize the type first. */
function findConfiguredCoin({ config, coinType }: { config: McpConfig; coinType: string }) {
	return Object.values(config.sdk.coins).find((coin) => coin.coinType === coinType);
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
	// Show the raw type, bounded like on-chain symbols, when it cannot be parsed.
	return onChainSymbol(parseStructName(coinType) ?? coinType);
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
	const configuredCoin = findConfiguredCoin({ config: bundle.config, coinType: canonicalType });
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
