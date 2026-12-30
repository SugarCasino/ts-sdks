// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { BetMetadataInput } from './bet-metadata.type.js';
import type { CoinSide, PvPCoinflipAction } from './game.type.js';
import type { PlaySessionBetOptions } from './play-session.type.js';
import type { TransactionSenderOptions, WithCoinType } from './shared-options.type.js';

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
