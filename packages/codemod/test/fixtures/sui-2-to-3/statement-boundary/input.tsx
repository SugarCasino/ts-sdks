export const answer = 42
import { getJsonRpcFullnodeUrl } from '@mysten/sui/jsonRpc'
(() => getJsonRpcFullnodeUrl('mainnet'))()
