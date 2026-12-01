import { getJsonRpcFullnodeUrl } from './other';
import { bcs } from '@mysten/bcs';

export const read = (bytes: Uint8Array) => bcs.MultiSig.parse(bytes).multisig_pk.pk_map;
export const url = getJsonRpcFullnodeUrl('mainnet');
