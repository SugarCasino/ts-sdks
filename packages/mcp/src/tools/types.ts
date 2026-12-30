// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SuiClientTypes } from '@mysten/sui/client';
import type { SugarNetwork } from '@sugarcasino/sdk';
import type { Game, PvPCoinflipAction } from '@sugarcasino/sdk/games';
import type { BuildTransactionResult, McpConfig, TransactionSummary } from '../runtime/types.js';
import type { JsonValue } from '../utils/json.js';
import type { WalletType } from '../wallet/credentials.js';
import type { ExecutionStatus } from '../wallet/execution-bridge.js';

export type ReadOnlyPlan = {
	mode: 'read-only';
	network: SugarNetwork;
	game: Game;
	action?: PvPCoinflipAction | undefined;
	config: McpConfig;
	plan: {
		target: string | null;
		typeArguments: Array<string>;
		requiredInputs: Array<string>;
		notes: Array<string>;
	};
};

export type ReadConfigResult = {
	network: SugarNetwork;
	config: McpConfig;
	supportedGames: Array<{
		id: Game;
		label: string;
		tools: Array<string>;
	}>;
	supportedFeatures: Array<{
		id: 'nfts' | 'referrals' | 'sweethouse';
		label: string;
		tools: Array<string>;
	}>;
};

export type ReadGameMetadataResult = ReadConfigResult & {
	game: {
		id: Game;
		label: string;
		packageId: string;
		coinType: string;
		parameters: JsonValue;
		ignoreCache: boolean;
		notes: Array<string>;
	};
};

export type NftSpec = {
	id: string;
	name: string;
	description: string;
	url: string;
	supply: string;
	available: string;
	price: string;
	priceDisplay: string;
};

export type Nft = {
	id: string;
	specId: string;
	name: string;
	description: string;
	url: string;
	imageUrl: string;
};

export type ListNftsResult = {
	network: SugarNetwork;
	config: McpConfig;
	owner: string;
	nftType: string;
	nftCatalog: Array<NftSpec>;
	ownedNfts: Array<Nft>;
};

export type ReferralClaimKind = 'commission' | 'level-up-usd-rewards';

export type ReferralClaimReadResult = {
	network: SugarNetwork;
	config: McpConfig;
	owner: string;
	referral: {
		kind: ReferralClaimKind;
		coinType: string;
		amount: string;
		amountDisplay: string;
		notes: Array<string>;
	};
};

export type ReferralClaimReadOnlyPlan = {
	mode: 'read-only';
	network: SugarNetwork;
	config: McpConfig;
	plan: ReadOnlyPlan['plan'];
	referral: {
		kind: ReferralClaimKind;
		coinType: string;
		packageId: string;
	};
};

export type NftV1MintReadOnlyPlan = {
	mode: 'read-only';
	network: SugarNetwork;
	config: McpConfig;
	plan: ReadOnlyPlan['plan'];
	nft: {
		packageId: string;
		factoryId: string;
	};
};

export type SweetHouseAction =
	| 'deposit'
	| 'redeem-request'
	| 'claim-own-redeem-request-after-delay';

export type SweetHouseReadOnlyPlan = {
	mode: 'read-only';
	network: SugarNetwork;
	config: McpConfig;
	plan: ReadOnlyPlan['plan'];
	sweethouse: {
		action: SweetHouseAction;
		coinType: string;
		packageId: string;
		sweetHouseId: string;
	};
};

export type WalletReadResult = {
	network: SugarNetwork;
	config: McpConfig;
	wallet: {
		owner: string;
		balances?:
			| Array<SuiClientTypes.Balance & { balanceDisplay: string; symbol: string }>
			| undefined;
		coins?:
			| Array<
					SuiClientTypes.Coin & {
						balanceDisplay: string;
						symbol: string;
					}
			  >
			| undefined;
		nextCursor?: string | null | undefined;
		hasNextPage?: boolean | undefined;
	};
};

export type ExecutionRequestResult = {
	mode: 'execute';
	network: SugarNetwork;
	config: McpConfig;
	summary: TransactionSummary;
	execution:
		| { requestId: string; approvalUrl?: string | undefined; status: 'pending' }
		| {
				wallet: 'play-session';
				address: string;
				status: 'success' | 'failed';
				digest: string;
				error?: string | undefined;
		  };
};

export type ExecutionStatusResult = {
	network: SugarNetwork;
	config: McpConfig;
	execution: ExecutionStatus;
};

export type ConnectionResult = {
	network: SugarNetwork;
	config: McpConfig;
	connection: {
		connected: boolean;
		address?: string | undefined;
		walletType?: WalletType | undefined;
		loginUrl?: string | undefined;
		command?: string | undefined;
		pid?: number | undefined;
		note?: string | undefined;
		status: 'connected' | 'pending' | 'logged-out';
	};
};

export type PlaySessionResult = {
	network: SugarNetwork;
	config: McpConfig;
	playSession: Record<string, unknown>;
};

export type ToolStructuredResult =
	| PlaySessionResult
	| ReadConfigResult
	| ReadGameMetadataResult
	| ListNftsResult
	| ReferralClaimReadResult
	| ReferralClaimReadOnlyPlan
	| NftV1MintReadOnlyPlan
	| SweetHouseReadOnlyPlan
	| ReadOnlyPlan
	| BuildTransactionResult
	| WalletReadResult
	| ExecutionRequestResult
	| ExecutionStatusResult
	| ConnectionResult;

export type ToolTextResult = {
	content: [{ type: 'text'; text: string }];
	structuredContent: ToolStructuredResult;
	_meta?: Record<string, unknown> | undefined;
};
