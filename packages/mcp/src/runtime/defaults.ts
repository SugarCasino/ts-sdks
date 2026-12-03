// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SugarNetwork } from '@sugarcasino/sdk';

export const DEFAULT_NETWORK: SugarNetwork = 'testnet';

/** MVR name of a Sugar Move package, such as `@suigar/core` or `@suigar/pvp-coinflip`. */
export function sugarMvrName(pkg: string): string {
	return `@suigar/${pkg}`;
}
