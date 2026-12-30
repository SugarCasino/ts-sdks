// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import type { Transaction } from '@mysten/sui/transactions';
import type { BetMetadataInput } from './bet-metadata.type.js';
import type { CoinSide, Game, PvPCoinflipAction } from './game.type.js';
import type { SugarConfig } from './sugar-config.type.js';

export type WithPartner<T> = T & {
	partner?: string | undefined;
};

export type WithThrowOnError<T> = T & {
	throwOnError?: boolean | undefined;
};

export type WithConfig<T = unknown> = T & {
	config: SugarConfig;
};

export type WithClient<T> = T & {
	client: ClientWithCoreApi;
};

/** Adds an optional signal that aborts the reads. */
export type WithSignal<T = unknown> = T & {
	signal?: AbortSignal | undefined;
};

export type WithGame<T, TGame extends Game = Game> = T & {
	game: TGame;
};

export type WithCoinType<T = unknown> = T & {
	coinType: string;
};

/** Common sender and gas settings for every SDK-built transaction. */
export type TransactionSenderOptions = {
	owner: string;
	gasBudget?: Parameters<Transaction['setGasBudgetIfNotSet']>[0] | undefined;
};

export type BaseTransactionOptions = TransactionSenderOptions & {
	metadata?: BetMetadataInput | undefined;
};

export type CoinTransactionOptions = WithCoinType<{
	useGasCoin?: boolean | undefined;
}>;

export type StakeTransactionOptions = {
	stake: number | bigint;
	cashStake?: number | bigint | undefined;
	betCount?: number | bigint | undefined;
};

/** A play session allowance and the coin type it stakes. */
export type PlaySessionCoinAllowance = WithCoinType<{ allowanceId: string }>;

/** The session that signs a standard game bet instead of the player's wallet. */
export type PlaySessionBetOptions = {
	/**
	 * Address of the session key, the transaction sender. `owner` stays the player who funds the bet
	 * and receives its payout.
	 */
	address: string;
	/** The session's frozen `SessionTerms` object. */
	termsId: string;
	/**
	 * The session's allowances, as `getPlaySession` returns them. The bet spends the one of its coin
	 * type.
	 */
	allowances: Array<PlaySessionCoinAllowance>;
};

export type SharedBetTransactionOptions = BaseTransactionOptions &
	CoinTransactionOptions &
	StakeTransactionOptions & {
		/**
		 * Places the bet with a play session: the session key signs, the stake comes from `owner`'s
		 * address balance through the session's allowance and the payout goes to `owner`. Metadata keys
		 * must be allowed by the session registry. `useGasCoin` does not apply.
		 */
		session?: PlaySessionBetOptions | undefined;
	};

export type CoinflipTransactionOptions = SharedBetTransactionOptions & {
	side: CoinSide;
};

export type KenoTransactionOptions = SharedBetTransactionOptions & {
	configId: number;
	picks: Array<number>;
};

export type LimboTransactionOptions = SharedBetTransactionOptions & {
	targetMultiplier: number;
	scale?: number | undefined;
};

export type PlinkoTransactionOptions = SharedBetTransactionOptions & {
	configId: number;
};

export type RangeTransactionOptions = SharedBetTransactionOptions & {
	leftPoint: number;
	rightPoint: number;
	outOfRange?: boolean | undefined;
	scale?: number | undefined;
};

export type SoccerTransactionOptions = SharedBetTransactionOptions & {
	configId: number;
	countryId: number;
	shotZoneId: number;
};

export type WheelTransactionOptions = SharedBetTransactionOptions & {
	configId: number;
};

type SharedPvPCoinflipBetTransactionOptions = BaseTransactionOptions & CoinTransactionOptions;

export type CreatePvPCoinflipTransactionOptions = Pick<StakeTransactionOptions, 'stake'> &
	SharedPvPCoinflipBetTransactionOptions & {
		side: CoinSide;
		isPrivate?: boolean | undefined;
	};

export type JoinPvPCoinflipTransactionOptions = SharedPvPCoinflipBetTransactionOptions & {
	/** Maximum stake in the lobby currency's base units, excluding gas. */
	maxStake?: bigint | undefined;
	gameId: string;
};

export type CancelPvPCoinflipTransactionOptions = WithCoinType<TransactionSenderOptions> & {
	gameId: string;
};

export type PvPCoinflipTransactionOptions<Action extends PvPCoinflipAction = PvPCoinflipAction> =
	Action extends 'create'
		? CreatePvPCoinflipTransactionOptions
		: Action extends 'join'
			? JoinPvPCoinflipTransactionOptions
			: Action extends 'cancel'
				? CancelPvPCoinflipTransactionOptions
				: never;

export type ClaimReferralCommissionOptions = WithCoinType<TransactionSenderOptions>;

export type ClaimReferralLevelUpUsdRewardsOptions = TransactionSenderOptions;

export type MintNftV1Options = TransactionSenderOptions &
	Pick<CoinTransactionOptions, 'useGasCoin'> & {
		maxPrice?: bigint | undefined;
		specId: string;
	};

export type DepositSweetHouseOptions = TransactionSenderOptions &
	CoinTransactionOptions & {
		amount: number | bigint;
	};

export type RedeemSweetHouseRequestOptions = Omit<DepositSweetHouseOptions, 'useGasCoin'>;

export type ClaimOwnSweetHouseRedeemRequestAfterDelayOptions = TransactionSenderOptions &
	WithCoinType<{
		requestId: string;
	}>;
