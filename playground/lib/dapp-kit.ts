import { createDAppKit } from '@mysten/dapp-kit-core';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { passkeyWalletInitializer } from '@sugarcasino/passkey-wallet';
import { sugar, type SugarNetwork } from '@sugarcasino/sdk';
import { findSessionOwner } from '@/lib/find-session-owner';
import { parsePlaygroundEnv } from '@/lib/playground-env';

type PlaygroundNetwork = Extract<SugarNetwork, 'testnet'>;

const PLAYGROUND_NETWORKS: [PlaygroundNetwork] = ['testnet'];

const GRPC_URLS: Record<PlaygroundNetwork, string> = {
	testnet: 'https://fullnode.testnet.sui.io:443',
};

const PLAYGROUND_ENV = parsePlaygroundEnv({
	grpcUrl: process.env['NEXT_PUBLIC_SUI_GRPC_URL'],
	playSessionPackageId: process.env['NEXT_PUBLIC_SUGAR_PLAY_SESSION_PACKAGE_ID'],
	playSessionRegistryId: process.env['NEXT_PUBLIC_SUGAR_PLAY_SESSION_REGISTRY_ID'],
	gamePackageIds: process.env['NEXT_PUBLIC_SUGAR_GAME_PACKAGE_IDS'],
});

function createClient(network: PlaygroundNetwork) {
	return new SuiGrpcClient({
		network,
		baseUrl: PLAYGROUND_ENV.grpcUrl ?? GRPC_URLS[network],
	}).$extend(sugar({ config: PLAYGROUND_ENV.config }));
}

export const dAppKit = createDAppKit({
	networks: PLAYGROUND_NETWORKS,
	defaultNetwork: 'testnet',
	autoConnect: true,
	createClient,
	// Signs with a passkey and executes through the client above, so it also works on a local fork.
	walletInitializers: [
		passkeyWalletInitializer({
			webauthn: { rpName: 'Sugar Playground' },
			onConnect: async (sign) =>
				findSessionOwner({
					client: createClient('testnet'),
					candidates: (await sign(crypto.getRandomValues(new Uint8Array(32)))).candidates.map(
						({ address }) => address,
					),
				}),
		}),
	],
	storageKey: 'sugar-playground:dapp-kit:wallet',
});

declare module '@mysten/dapp-kit-react' {
	interface Register {
		dAppKit: typeof dAppKit;
	}
}
