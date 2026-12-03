// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizeStructTag, parseStructTag } from '@mysten/sui/utils';

/**
 * Extracts and normalizes the first generic coin type from a Move object type.
 *
 * PvP Coinflip game object types encode the wager coin as their first type parameter, for example
 * `Game<0x2::sui::SUI>`. This helper converts that generic type argument into the SDK's canonical
 * struct tag string.
 *
 * @param type Fully qualified Move object type with the coin type as its first generic argument.
 * @returns Normalized coin type struct tag.
 */
export function parseCoinType(type: string): string {
	const coinType = parseStructTag(type).typeParams[0];
	if (coinType == null || coinType === '') {
		throw new TypeError(`Unable to parse coin type from ${type}`);
	}

	return normalizeStructTag(coinType);
}
