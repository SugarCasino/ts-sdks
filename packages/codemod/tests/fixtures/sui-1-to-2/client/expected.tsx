import { SuiJsonRpcClient as Client, getJsonRpcFullnodeUrl as getFullnodeUrl } from '@mysten/sui/jsonRpc';
import type { SuiJsonRpcClientOptions as SuiClientOptions } from '@mysten/sui/jsonRpc';

export const main = new Client({ url: getFullnodeUrl('mainnet'), network: 'mainnet' });
export const explicit = new Client({ network: 'testnet', url: getFullnodeUrl('testnet') });
export const make = (custom: SuiClientOptions) => new Client(custom);
export const shadow = (getFullnodeUrl: Function) => new Client({ url: getFullnodeUrl('mainnet') });
export const derived = new Client({ url: getFullnodeUrl('devnet').replace('devnet', 'mainnet') });
