// Public Sui networks
import { getJsonRpcFullnodeUrl as endpoint } from '@mysten/sui/jsonRpc';
export const urls = {
	mainnet: endpoint('mainnet'),
	testnet: endpoint('testnet'),
	devnet: endpoint('devnet'),
	localnet: endpoint('localnet'),
};
