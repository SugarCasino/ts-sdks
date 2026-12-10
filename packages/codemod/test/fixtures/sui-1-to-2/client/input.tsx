import { SuiClient as Client, getFullnodeUrl } from '@mysten/sui/client';
import type { SuiClientOptions } from '@mysten/sui/client';

export const main = new Client({ url: getFullnodeUrl('mainnet') });
export const explicit = new Client({ network: 'testnet', url: getFullnodeUrl('testnet') });
export const make = (custom: SuiClientOptions) => new Client(custom);
export const shadow = (getFullnodeUrl: Function) => new Client({ url: getFullnodeUrl('mainnet') });
export const derived = new Client({ url: getFullnodeUrl('devnet').replace('devnet', 'mainnet') });
