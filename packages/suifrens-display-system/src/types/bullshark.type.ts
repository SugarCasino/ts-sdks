// Original character types by Mysten Labs. Sugar extended them with gesture and rendering options.
// Copyright (c) Sugar (modifications)
// SPDX-License-Identifier: Apache-2.0

import type { BULLSHARK_FIN_STYLES } from '../constants/fin-styles.js';
import type { SuiFrenAppearance } from './appearance.type.js';

export type BullsharkFinStyle = (typeof BULLSHARK_FIN_STYLES)[number];

export type BullsharkAttributes = SuiFrenAppearance & {
	finStyle: BullsharkFinStyle;
};

export type BullsharkTheme = {
	head: string;
	body: string;
	legs: string;
	hands: string;
	fin: string;
	tail: string;
	patterns: string;
};
