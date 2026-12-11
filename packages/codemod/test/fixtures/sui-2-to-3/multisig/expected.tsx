import { bcs as codec } from '@mysten/sui/bcs';

export const read = (bytes: Uint8Array) => codec.MultiSig.parse(bytes).multisigPk.pkMap;
export const readKey = (base64: string) => codec.MultiSigPublicKey.fromBase64(base64).pkMap;
