// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs } from '@mysten/sui/bcs';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { fromBase64, normalizeSuiAddress } from '@mysten/sui/utils';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { PasskeyWalletHostSignRequest } from '@sugarcasino/passkey-wallet/host';
import { PasskeyWalletHost } from '@sugarcasino/passkey-wallet/host/react';
import '@sugarcasino/passkey-wallet/host/style.css';

const APP_ORIGIN = import.meta.env.VITE_APP_ORIGIN ?? 'http://localhost:5173';

const SUI_FRAMEWORK = normalizeSuiAddress('0x2');

const CLIENTS = [
	new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' }),
];

/**
 * Demo policy only: signs messages, and transactions that call only the Sui framework and send
 * objects back to the sender, such as the demo's self-transfer. Anything else opens the popup. A
 * real app allows only its own calls, with limits.
 */
function policy(request: PasskeyWalletHostSignRequest) {
	if (request.kind === 'personal-message') {
		return true;
	}

	const { commands, inputs } = request.transaction.getData();
	return commands.every((command) => {
		if (command.MoveCall != null) {
			return normalizeSuiAddress(command.MoveCall.package) === SUI_FRAMEWORK;
		}

		if (command.TransferObjects != null) {
			const { address } = command.TransferObjects;
			const input = address.$kind === 'Input' ? inputs[address.Input] : undefined;
			return (
				input?.Pure != null &&
				bcs.Address.parse(fromBase64(input.Pure.bytes)) === normalizeSuiAddress(request.address)
			);
		}

		return command.SplitCoins != null || command.MergeCoins != null;
	});
}

createRoot(document.querySelector('#root')!).render(
	<StrictMode>
		<PasskeyWalletHost
			clients={CLIENTS}
			allowedOrigins={[APP_ORIGIN]}
			policy={policy}
			sessionDurationMs={Number(
				import.meta.env.VITE_SESSION_DURATION_MS ?? 7 * 24 * 60 * 60 * 1000,
			)}
			webauthn={{ rpName: 'Demo Wallet' }}
		/>
	</StrictMode>,
);
