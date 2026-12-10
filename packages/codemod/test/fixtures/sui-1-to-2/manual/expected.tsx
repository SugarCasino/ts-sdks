import { SuiClient, ClientWithCoreApi } from '@mysten/sui/client';
import { Experimental_CoreClient, Other } from '@mysten/sui/experimental';
import * as rpc from '@mysten/sui/client';
import { getJsonRpcFullnodeUrl as endpoint, SuiJsonRpcClient as Client } from '@mysten/sui/jsonRpc';
export const custom = new Client({ ...overrides, url: endpoint('testnet') });
export const ambiguous = new Client({ [option]: value, url: endpoint('mainnet') });
export const separate = new SuiClient({ url: rpc.getFullnodeUrl('mainnet') });
