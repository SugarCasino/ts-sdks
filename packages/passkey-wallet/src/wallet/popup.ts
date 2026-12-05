// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { PasskeyCancelledError } from '../errors.js';

/** Wide enough for the browser's passkey prompt, which opens over the window (about 450 px). */
const WALLET_WINDOW_WIDTH = 460;

const WALLET_WINDOW_HEIGHT = 640;

/** Opens a blank wallet window at the top right of the dApp window. Throws when blocked. */
export function openWalletWindow() {
	const left = Math.max(0, window.screenX + window.outerWidth - WALLET_WINDOW_WIDTH);
	const top = Math.max(0, window.screenY);
	const popup = window.open(
		'about:blank',
		'_blank',
		`popup,width=${WALLET_WINDOW_WIDTH},height=${WALLET_WINDOW_HEIGHT},left=${left},top=${top}`,
	);
	if (popup == null) {
		throw new Error('Failed to open new window');
	}

	return popup;
}

/** Maps a closed or refused popup to `PasskeyCancelledError`. */
export async function withCancellation<T>(request: Promise<T>): Promise<T> {
	try {
		return await request;
	} catch (error) {
		throw new PasskeyCancelledError(
			error instanceof Error ? error.message : 'The wallet request was cancelled.',
			{ cause: error },
		);
	}
}
