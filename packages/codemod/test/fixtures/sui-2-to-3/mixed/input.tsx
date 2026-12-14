import { getJsonRpcFullnodeUrl as lookup } from '@mysten/sui/jsonRpc';

export const local = lookup('localnet');
export const dynamic = (network: 'mainnet' | 'testnet') => lookup(network);
export const shadow = (lookup: (network: string) => string) => lookup('testnet');
