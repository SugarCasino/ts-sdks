// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { createElement, useCallback, useState } from 'react';
import {
	PASSKEY_WALLET_HOST_TAG,
	type PasskeyWalletHostElement,
	type PasskeyWalletHostElementOptions,
} from './element.js';

export type PasskeyWalletHostProps = PasskeyWalletHostElementOptions;

/**
 * Wallet page for the dApps listed in `allowedOrigins`: renders `<passkey-wallet-host>`, which
 * carries its own styles. Render it alone on a dedicated origin with a strict Content Security
 * Policy. Options are read once, at mount.
 */
export function PasskeyWalletHost(props: PasskeyWalletHostProps) {
	const [options] = useState(props);
	const attach = useCallback(
		(element: PasskeyWalletHostElement | null) => {
			if (element != null) {
				element.options = options;
			}
		},
		[options],
	);
	return createElement(PASSKEY_WALLET_HOST_TAG, { ref: attach });
}
