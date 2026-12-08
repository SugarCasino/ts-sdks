// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import {
	coinWithBalance,
	Transaction,
	type TransactionArgument,
	type TransactionResult,
} from '@mysten/sui/transactions';
import { normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import { normalizeMoveArguments } from '../contracts/utils/index.js';
import { resolvePriceInfoObjectId } from '../helpers/config.js';
import { encodeBetMetadata } from '../helpers/metadata.js';
import { optionalOptions } from '../helpers/options.js';
import {
	addPlaySessionStake,
	PLAY_SESSION_GAME_ARGUMENT_TYPES,
	resolvePlaySessionConfig,
} from '../helpers/play-session.js';
import { checkSpendingLimit } from '../helpers/spending-limit.js';
import type {
	PlaySessionBetOptions,
	SharedBetTransactionOptions,
	StandardGame,
	TransactionSenderOptions,
	WithConfig,
	WithPartner,
} from '../types/index.js';
import { DEFAULT_GAS_BUDGET_MIST } from '../utils/constants.js';

const MAX_U64 = 2n ** 64n - 1n;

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

/** Sends a transaction result to the normalized `owner` address. */
export function transferToOwner(tx: Transaction, result: TransactionArgument, owner: string): void {
	tx.transferObjects([result], tx.pure.address(normalizeSuiAddress(owner)));
}

/** Withdraws `amount` of `type`, rejecting it when it exceeds the caller's spending limit. */
export function spendingLimitedCoin(
	tx: Transaction,
	{
		type,
		amount,
		maximum,
		useGasCoin,
	}: {
		type: string;
		amount: bigint;
		maximum: bigint | undefined;
		useGasCoin?: boolean | undefined;
	},
): TransactionResult {
	return tx.coin({
		type,
		balance: checkSpendingLimit(amount, maximum),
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

export function buildSharedStandardGameBetTransaction<
	const TGameArgs extends ReadonlyArray<unknown>,
>(
	options: WithConfig<WithPartner<SharedBetTransactionOptions>>,
	game: StandardGame,
	play: StandardGamePlay<TGameArgs>,
	packageId: string | undefined,
	gameArgs: TGameArgs,
): Transaction {
	if (options.session != null) {
		return buildPlaySessionGameBetTransaction(options, options.session, game, packageId, gameArgs);
	}
	const { config, owner, coinType, stake, cashStake, betCount, useGasCoin } = options;
	const tx = createBaseTransaction(options);
	const normalizedCoinType = normalizeStructTag(coinType);
	const resolvedStake = transactionAmount(stake);
	const resolvedCashStake = cashStake == null ? resolvedStake : transactionAmount(cashStake);
	const resolvedBetCount = transactionAmount(betCount ?? 1);
	const encodedMetadata = encodeBetMetadata(options);
	const priceInfoObjectId = resolvePriceInfoObjectId({
		config,
		coinType: normalizedCoinType,
	});

	const rewardCoin = tx.add(
		play({
			...optionalOptions({ package: packageId }),
			typeArguments: [normalizedCoinType],
			arguments: [
				config.objectIds.sweetHouse,
				resolvedStake,
				coinWithBalance({
					type: normalizedCoinType,
					balance: resolvedCashStake,
					...optionalOptions({ useGasCoin }),
				}),
				resolvedBetCount,
				...gameArgs,
				encodedMetadata.keys,
				encodedMetadata.values,
				priceInfoObjectId,
			],
		}),
	);

	transferToOwner(tx, rewardCoin, owner);
	return tx;
}

/**
 * The game's `play_with_session`, signed by the session key: the stake comes from `owner`'s address
 * balance through the allowance and the game pays `owner` itself.
 */
function buildPlaySessionGameBetTransaction(
	options: WithConfig<SharedBetTransactionOptions>,
	session: PlaySessionBetOptions,
	game: StandardGame,
	packageId: string | undefined,
	gameArgs: ReadonlyArray<unknown>,
): Transaction {
	const { config, owner, coinType, stake, cashStake, betCount, gasBudget } = options;
	const playSession = resolvePlaySessionConfig(config);
	const tx = createBaseTransaction({ owner: session.address, gasBudget });
	const normalizedCoinType = normalizeStructTag(coinType);
	const resolvedStake = transactionAmount(stake);
	const resolvedCashStake = cashStake == null ? resolvedStake : transactionAmount(cashStake);
	if (resolvedCashStake > resolvedStake) {
		// `play_with_session` aborts instead of refunding the excess.
		throw new RangeError('A play session bet cannot withdraw more than its stake.');
	}
	// The registry accepts only its own metadata keys; the partner was pinned when the session opened.
	const encodedMetadata = encodeBetMetadata({ metadata: options.metadata });
	const priceInfoObjectId = resolvePriceInfoObjectId({ config, coinType: normalizedCoinType });

	const sessionStake = addPlaySessionStake(tx, {
		playSession,
		session,
		owner,
		coinType: normalizedCoinType,
		amount: resolvedCashStake,
	});
	tx.moveCall({
		package: packageId ?? `@suigar/${game}`,
		module: game,
		function: 'play_with_session',
		typeArguments: [normalizedCoinType],
		arguments: normalizeMoveArguments(
			[
				config.objectIds.sweetHouse,
				playSession.registryId,
				session.termsId,
				sessionStake,
				resolvedStake,
				transactionAmount(betCount ?? 1),
				...gameArgs,
				tx.pure.vector('string', encodedMetadata.keys),
				tx.pure.vector('vector<u8>', encodedMetadata.values),
				priceInfoObjectId,
				tx.object.clock(),
				tx.object.random(),
			],
			[
				null,
				null,
				null,
				null,
				'u64',
				'u64',
				...PLAY_SESSION_GAME_ARGUMENT_TYPES[game],
				null,
				null,
				null,
				null,
				null,
			],
		),
	});
	return tx;
}
