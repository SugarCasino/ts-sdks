import * as rpc from '@mysten/sui/jsonRpc';
import * as sui from '@mysten/sui/bcs';

// Réseau 🌐
export const test = rpc.getJsonRpcFullnodeUrl("testnet");
export const endpoint = (network: string) => rpc.getJsonRpcFullnodeUrl(network);
export const data = (bytes: Uint8Array) => sui.bcs.MultiSig.parse(bytes).multisig_pk.pk_map;
export const external = (rpc: Service) => rpc.getJsonRpcFullnodeUrl('mainnet');
