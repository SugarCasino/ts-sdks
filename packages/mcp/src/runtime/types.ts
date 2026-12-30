// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SuiClientTypes } from '@mysten/sui/client';
import type { sugar, SugarClient, SugarNetwork } from '@sugarcasino/sdk';
import type { Game, PvPCoinflipAction } from '@sugarcasino/sdk/games';
import type { parseSugarEvent } from '@sugarcasino/sdk/utils';
import type { FormattedAmount } from '../utils/index.js';
import type { JsonValue } from '../utils/json.js';

export type SugarConfig = ReturnType<SugarClient['getConfig']>;
export type SugarConfigOverrides = NonNullable<Parameters<typeof sugar>[0]>['config'];

export type RawDryRunResult = SuiClientTypes.SimulateTransactionResult<{
	effects: true;
	events: true;
	balanceChanges: true;
}>;

export type DryRunResult = Record<string, JsonValue>;

export type SugarMcpConfigInput = {
	network?: SugarNetwork | undefined;
	providerUrl?: string | undefined;
	config?: SugarConfigOverrides | undefined;
	partner?: string | undefined;
};

export type McpConfig = {
	network: SugarNetwork;
	providerUrl: string;
	sdk: SugarConfig;
};

export type TransactionCommandSummary = {
	kind: string;
	target?: string | undefined;
	typeArguments?: Array<string> | undefined;
};

export type TransactionSummaryDetails = {
	game?: Game | undefined;
	action?: PvPCoinflipAction | undefined;
	coinType?: string | undefined;
	stake?: string | undefined;
	stakeDisplay?: string | undefined;
	cashStake?: string | undefined;
	cashStakeDisplay?: string | undefined;
	betCount?: string | undefined;
	coinDecimals?: number | undefined;
	gameInputs?: Record<string, JsonValue> | undefined;
	/** What an opening lets the session key do, for the person who approves it. */
	playSession?:
		| {
				sessionAddress: string;
				coins: Array<{ coinType: string; stakeLimit: string; stakeLimitDisplay: string }>;
				expiresAt: string;
				gasFloat: string;
				gasFloatDisplay: string;
				partner: string | null;
		  }
		| undefined;
};

export type TransactionSummaryContext = Omit<TransactionSummaryDetails, 'stake'> & {
	stake?: TransactionSummaryDetails['stake'] | bigint | number | undefined;
	gasBudget?: string | bigint | number | undefined;
};

export type TransactionSummaryFormattingContext = Pick<TransactionSummaryDetails, 'coinDecimals'>;

export type TransactionSummary = {
	sender: string | null;
	gasBudget: string | null;
	gasBudgetDisplay: string | null;
	gasPrice: string | null;
	commandCount: number;
	commands: Array<TransactionCommandSummary>;
	inputs: number;
	objectInputs: Array<string>;
} & TransactionSummaryDetails;

export type DryRunEventSummary = {
	type: string;
	game?: Game | undefined;
	event?: NonNullable<ReturnType<typeof parseSugarEvent>>['event']['type'] | undefined;
	fields: Record<string, JsonValue>;
};

export type DryRunSummary = {
	success: boolean;
	error: string | null;
	gasUsed: {
		computation: FormattedAmount | null;
		storage: FormattedAmount | null;
		rebate: FormattedAmount | null;
		nonRefundableStorageFee: FormattedAmount | null;
		net: FormattedAmount | null;
	};
	balanceChanges: Array<{
		address: string;
		coinType: string;
		amount: FormattedAmount;
	}>;
	events: Array<DryRunEventSummary>;
};

export type BuildTransactionResult = {
	mode: 'build' | 'dry-run';
	network: SugarNetwork;
	config: McpConfig;
	summary: TransactionSummary;
	transactionBytesBase64?: string | undefined;
	dryRun?: DryRunResult | undefined;
	dryRunSummary?: DryRunSummary | undefined;
	errors?: Array<string> | undefined;
};
