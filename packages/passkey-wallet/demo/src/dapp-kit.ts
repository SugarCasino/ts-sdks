// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { createDAppKit } from '@mysten/dapp-kit-react';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { registerPasskeyWallet } from '@sugarcasino/passkey-wallet';

export const dAppKit = createDAppKit({
	networks: ['testnet'],
	defaultNetwork: 'testnet',
	createClient: (network) =>
		new SuiGrpcClient({ network, baseUrl: 'https://fullnode.testnet.sui.io:443' }),
});

export const { wallet: passkeyWallet } = registerPasskeyWallet({
	clients: [dAppKit.getClient('testnet')],
	passkey: { rpName: 'Passkey wallet demo' },
});

declare module '@mysten/dapp-kit-react' {
	interface Register {
		dAppKit: typeof dAppKit;
	}
}
