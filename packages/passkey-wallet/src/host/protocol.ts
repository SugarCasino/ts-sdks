// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

/** Marks the messages between a dApp and the hidden signer frame of a wallet host. */
export const FRAME_SOURCE = 'passkey-wallet-frame';

/**
 * `extraRequestOptions` of a popup request. `appIcon` is the dApp's icon as a data URL. `create`
 * makes a connect request create a new passkey named `label`.
 */
export type PopupRequestOptions = { appIcon?: string; create?: true; label?: string };

/** A signature the frame gives without a prompt, if the session and the host policy allow it. */
export type FrameSignRequest =
	| { type: 'sign-transaction'; address: string; chain: string; session: string; bytes: string }
	| {
			type: 'sign-personal-message';
			address: string;
			chain: string;
			session: string;
			message: string;
	  };

export type FrameRequest = { source: typeof FRAME_SOURCE; id: string } & (
	| FrameSignRequest
	| { type: 'disconnect' }
);

export type FrameResponse = { source: typeof FRAME_SOURCE; id: string } & (
	| { ok: true; bytes: string; signature: string }
	/** `approval-required`: open the popup, where the user reviews the request and unlocks. */
	| { ok: false; reason: 'approval-required' | 'invalid-request' }
);

/** Whether a message has the shape of a frame response. Check its origin as well. */
export function isFrameResponse(data: unknown): data is FrameResponse {
	return (
		typeof data === 'object' &&
		data != null &&
		'source' in data &&
		data.source === FRAME_SOURCE &&
		'id' in data &&
		typeof data.id === 'string' &&
		'ok' in data
	);
}
