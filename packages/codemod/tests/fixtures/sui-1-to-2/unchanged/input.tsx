import { SuiClient, getFullnodeUrl, Commands } from './user-library';
import type { SuiClientTypes } from '@mysten/sui/client';
export const client = new SuiClient({ url: getFullnodeUrl('mainnet') });
export const docs = 'import { Commands } from "@mysten/sui/transactions"';
