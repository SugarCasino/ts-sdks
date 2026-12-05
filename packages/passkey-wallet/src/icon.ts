// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { toBase64 } from '@mysten/sui/utils';
import type { WalletIcon } from '@mysten/wallet-standard';
import { utf8ToBytes } from '@noble/hashes/utils.js';

const ICON_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="6 6 180 180"><defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="#afbdce"/><stop offset="1" stop-color="#7d88a1"/></linearGradient><g id="k"><path fill-rule="evenodd" d="M116.5 91a19.5 19.5 0 1 0 39 0 19.5 19.5 0 1 0-39 0zm13.5-6a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0z"/><path d="M130.5 104h11.5v8l8 10-8 8v3l5 5.5v1.5l-4 4-6.5 7h-.5l-5.5-6.5z"/></g><mask id="m"><rect x="6" y="6" width="180" height="180" fill="#fff"/><use href="#k" stroke="#000" stroke-width="22" stroke-linejoin="round"/></mask></defs><rect x="6" y="6" width="180" height="180" rx="40" fill="url(#g)"/><g fill="#fff" stroke="#fff"><circle cx="82.5" cy="66.5" r="23.5" stroke="none"/><path mask="url(#m)" stroke="none" d="M35 137c0-21 21-36 47.5-36S130 116 130 137v2a4 4 0 0 1-4 4H39a4 4 0 0 1-4-4z"/><use href="#k" stroke-width="1.5" stroke-linejoin="round"/></g></svg>';

/** Default wallet icon: a person with a key, the usual passkey symbol. */
export const ICON: WalletIcon = `data:image/svg+xml;base64,${toBase64(utf8ToBytes(ICON_SVG))}`;
