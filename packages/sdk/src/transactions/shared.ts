// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import {
	Transaction,
	type TransactionArgument,
	type TransactionResult,
} from '@mysten/sui/transactions';
import { normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import { resolvePriceInfoObjectId } from '../helpers/config.js';
import { encodeBetMetadata, encodeSessionBetMetadata } from '../helpers/metadata.js';
import { optionalOptions } from '../helpers/options.js';
import { addPlaySessionStake, resolvePlaySessionConfig } from '../helpers/play-session.js';
import { COIN_SIDES } from '../types/game.type.js';
import type {
	CoinSide,
	PlaySessionBetOptions,
	SharedBetTransactionOptions,
	TransactionSenderOptions,
	WithConfig,
	WithPartner,
} from '../types/index.js';
import { DEFAULT_GAS_BUDGET_MIST } from '../utils/constants.js';

/** Generated `play_v2` helper: shared bet arguments, then the game's own arguments. */
type StandardGamePlay<TGameArgs extends ReadonlyArray<unknown>> = (options: {
	package?: string;
	arguments: [
		string,
		bigint,
		TransactionArgument,
		bigint,
		...TGameArgs,
		Array<string>,
		Array<Array<number>>,
		string,
	];
	typeArguments: [string];
}) => (tx: Transaction) => TransactionResult;

/** Generated `play_with_session` helper: shared session bet arguments, then the game's own. */
type StandardGamePlayWithSession<TGameArgs extends ReadonlyArray<unknown>> = (options: {
	package?: string;
	arguments: [
		string,
		string,
		string,
		TransactionArgument,
		bigint,
		bigint,
		...TGameArgs,
		Array<string>,
		Array<Array<number>>,
		string,
	];
	typeArguments: [string];
}) => (tx: Transaction) => TransactionResult;

/** A standard game's bet options with its generated calls and its own Move arguments. */
type StandardGameBet<TGameArgs extends ReadonlyArray<unknown>> = {
	options: WithConfig<WithPartner<SharedBetTransactionOptions>>;
	play: StandardGamePlay<TGameArgs>;
	playWithSession: StandardGamePlayWithSession<TGameArgs>;
	packageId: string | undefined;
	gameArgs: TGameArgs;
};

const MAX_U64 = 2n ** 64n - 1n;

/** Convert a transaction amount in base units without rounding JavaScript numbers. */
export function transactionAmount(value: number | bigint): bigint {
	if (typeof value !== 'number' && typeof value !== 'bigint') {
		throw new TypeError('Transaction amounts must be numbers or bigint.');
	}
	if (typeof value === 'number' && !Number.isSafeInteger(value)) {
		throw new RangeError('Transaction amounts must use safe integer numbers or bigint.');
	}
	const amount = BigInt(value);
	if (amount < 0n || amount > MAX_U64) {
		throw new RangeError('Transaction amounts must be between 0 and 2^64 - 1.');
	}
	return amount;
}

/** The Move bet on a coin side: true for tails. */
export function isTails(side: CoinSide): boolean {
	if (!COIN_SIDES.includes(side)) {
		throw new RangeError(`Unsupported coin side: ${side}`);
	}
	return side === 'tails';
}

/** Sends a transaction result to the normalized `owner` address. */
export function transferToOwner({
	tx,
	result,
	owner,
}: {
	tx: Transaction;
	result: TransactionArgument;
	owner: string;
}): void {
	tx.transferObjects([result], tx.pure.address(normalizeSuiAddress(owner)));
}

/** Withdraws `amount` of `type`, rejecting it when it exceeds the caller's spending limit. */
export function spendingLimitedCoin({
	tx,
	type,
	amount,
	maximum,
	useGasCoin,
}: {
	tx: Transaction;
	type: string;
	amount: bigint;
	maximum: bigint | undefined;
	useGasCoin?: boolean | undefined;
}): TransactionResult {
	if (maximum !== undefined) {
		if (typeof maximum !== 'bigint' || maximum < 0n) {
			throw new RangeError('The spending limit must be a non-negative bigint in base units.');
		}
		if (amount > maximum) {
			throw new RangeError('The required amount exceeds the configured spending limit.');
		}
	}
	return tx.coin({
		type,
		balance: amount,
		...optionalOptions({ useGasCoin }),
	});
}

/** Creates a transaction with its sender and default gas budget configured. */
export function createBaseTransaction({ owner, gasBudget }: TransactionSenderOptions): Transaction {
	const tx = new Transaction();
	tx.setSenderIfNotSet(normalizeSuiAddress(owner));
	tx.setGasBudgetIfNotSet(gasBudget ?? DEFAULT_GAS_BUDGET_MIST);
	return tx;
}

/** Creates the transaction `sender` signs and resolves the coin type and stakes of the bet. */
function prepareStandardGameBet({
	options: { coinType, stake, cashStake, gasBudget },
	sender,
}: {
	options: SharedBetTransactionOptions;
	sender: string;
}): { tx: Transaction; coinType: string; stake: bigint; cashStake: bigint } {
	const tx = createBaseTransaction({ owner: sender, gasBudget });
	const normalizedCoinType = normalizeStructTag(coinType);
	const resolvedStake = transactionAmount(stake);
	return {
		tx,
		coinType: normalizedCoinType,
		stake: resolvedStake,
		cashStake: cashStake == null ? resolvedStake : transactionAmount(cashStake),
	};
}

/** Signed by the owner: the stake is a coin of theirs and the payout is transferred to them. */
export function buildSharedStandardGameBetTransaction<
	const TGameArgs extends ReadonlyArray<unknown>,
>({
	options,
	play,
	playWithSession,
	packageId,
	gameArgs,
}: StandardGameBet<TGameArgs>): Transaction {
	const { config, owner, session, useGasCoin } = options;
	if (session != null) {
		return buildPlaySessionGameBetTransaction({
			options,
			session,
			playWithSession,
			packageId,
			gameArgs,
		});
	}
	const { tx, coinType, stake, cashStake } = prepareStandardGameBet({ options, sender: owner });
	const betCount = transactionAmount(options.betCount ?? 1);
	const encodedMetadata = encodeBetMetadata(options);
	const priceInfoObjectId = resolvePriceInfoObjectId({ config, coinType });

	const rewardCoin = tx.add(
		play({
			...optionalOptions({ package: packageId }),
			typeArguments: [coinType],
			arguments: [
				config.objectIds.sweetHouse,
				stake,
				tx.coin({
					type: coinType,
					balance: cashStake,
					...optionalOptions({ useGasCoin }),
				}),
				betCount,
				...gameArgs,
				encodedMetadata.keys,
				encodedMetadata.values,
				priceInfoObjectId,
			],
		}),
	);

	transferToOwner({ tx, result: rewardCoin, owner });
	return tx;
}

/**
 * The game's `play_with_session`, signed by the session key: the stake comes from `owner`'s address
 * balance through the allowance and the game pays `owner` itself.
 */
function buildPlaySessionGameBetTransaction<const TGameArgs extends ReadonlyArray<unknown>>({
	options,
	session,
	playWithSession,
	packageId,
	gameArgs,
}: Omit<StandardGameBet<TGameArgs>, 'play'> & { session: PlaySessionBetOptions }): Transaction {
	const { config, owner, betCount, metadata } = options;
	const playSession = resolvePlaySessionConfig(config);
	const { tx, coinType, stake, cashStake } = prepareStandardGameBet({
		options,
		sender: session.address,
	});
	if (cashStake > stake) {
		// `play_with_session` aborts instead of refunding the excess.
		throw new RangeError('A play session bet cannot withdraw more than its stake.');
	}
	// The registry accepts only its own metadata keys; the partner was pinned when the session opened.
	const encodedMetadata = encodeSessionBetMetadata(metadata);
	const priceInfoObjectId = resolvePriceInfoObjectId({ config, coinType });

	const sessionStake = addPlaySessionStake({
		tx,
		playSession,
		session,
		owner,
		coinType,
		amount: cashStake,
	});
	tx.add(
		playWithSession({
			...optionalOptions({ package: packageId }),
			typeArguments: [coinType],
			arguments: [
				config.objectIds.sweetHouse,
				playSession.registryId,
				session.termsId,
				sessionStake,
				stake,
				transactionAmount(betCount ?? 1),
				...gameArgs,
				encodedMetadata.keys,
				encodedMetadata.values,
				priceInfoObjectId,
			],
		}),
	);
	return tx;
}
