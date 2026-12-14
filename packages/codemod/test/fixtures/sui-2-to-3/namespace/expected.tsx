import * as rpc from '@mysten/sui/jsonRpc';
import * as sui from '@mysten/sui/bcs';

// Réseau 🌐
export const test = "https://fullnode.testnet.sui.io:443";
export const endpoint = (network: string) => rpc.getJsonRpcFullnodeUrl(network);
export const data = (bytes: Uint8Array) => sui.bcs.MultiSig.parse(bytes).multisigPk.pkMap;
export const external = (rpc: Service) => rpc.getJsonRpcFullnodeUrl('mainnet');
