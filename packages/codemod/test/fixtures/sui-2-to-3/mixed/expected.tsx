import { getJsonRpcFullnodeUrl as lookup } from '@mysten/sui/jsonRpc';

export const local = 'http://127.0.0.1:9000';
export const dynamic = (network: 'mainnet' | 'testnet') => lookup(network);
export const shadow = (lookup: (network: string) => string) => lookup('testnet');
