// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { SUI_DECIMALS, SUI_TYPE_ARG } from '@mysten/sui/utils';
import type { SugarCoinRegistry } from '../../types/index.js';

export const COINS: SugarCoinRegistry = {
	sui: {
		coinType: SUI_TYPE_ARG,
		decimals: SUI_DECIMALS,
		priceInfoObjectId: '0x89b2add829cb6fcd017153fff428bc9faec4d06d643ecfc435af5b55a9e987f0',
	},
	usdc: {
		coinType: '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC',
		decimals: 6,
		priceInfoObjectId: '0x6ddfc6f9921e55998cbc2e68f78eba897981d79ac17f66c5277bc38954a2a3f8',
	},
};
