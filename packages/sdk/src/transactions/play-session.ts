// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import type { Transaction } from '@mysten/sui/transactions';
import { normalizeStructTag, normalizeSuiAddress, SUI_TYPE_ARG } from '@mysten/sui/utils';
import {
	authorizeCoin,
	endSession,
	openSession,
	sealSession,
} from '../contracts/play-session/play_session.js';
import { none } from '../contracts/stdlib/option.js';
import { proposeForApp, RateLimit, revoke as revokeAllowance } from '../contracts/sui/allowance.js';
import { Balance, sendFunds } from '../contracts/sui/balance.js';
import { encodeBetMetadata } from '../helpers/metadata.js';
import {
	playSessionAllowanceName,
	resolvePlaySessionConfig,
	U256_MAX,
} from '../helpers/play-session.js';
import type {
	EndPlaySessionOptions,
	OpenPlaySessionOptions,
	PlaySessionAllowanceRef,
	RevokePlaySessionOptions,
	WithClient,
	WithConfig,
	WithPartner,
} from '../types/index.js';
import { createBaseTransaction, transactionAmount } from './shared.js';

/** Gas budget of `end`: what it leaves unspent stays on the session key. */
const END_GAS_BUDGET = 20_000_000n;
/** Session length when `expiresAtMs` is omitted: every session ends. */
const DEFAULT_DURATION_MS = 86_400_000;
const DEFAULT_SESSION_NAME = 'Sugar play session';
const SUI_COIN_TYPE = normalizeStructTag(SUI_TYPE_ARG);

const balanceType = (coinType: string) =>
	normalizeStructTag(Balance.typeTag({ typeArguments: [coinType] }));

/**
 * Moves the owner's `coinType` coin objects into the address balance, where session stakes draw
 * from. Native SUI keeps the gas budget and `gasFloat` in coins: they pay this transaction. Reads
 * the balance when added; building the transaction waits for it.
 */
function depositCoinObjects({
	client,
	owner,
	coinType,
	gasFloat,
}: {
	client: ClientWithCoreApi;
	owner: string;
	coinType: string;
	gasFloat: bigint;
}) {
	return async (tx: Transaction) => {
		const { balance } = await client.core.getBalance({ owner, coinType });
		const reserve =
			coinType === SUI_COIN_TYPE ? BigInt(tx.getData().gasData.budget ?? 0) + gasFloat : 0n;
		const movable = BigInt(balance.coinBalance) - reserve;
		if (movable <= 0n) {
			return;
		}
		// `tx.balance` draws the address balance first, so it takes that too and sends it back.
		tx.add(
			sendFunds({
				typeArguments: [coinType],
				arguments: [
					tx.balance({ type: coinType, balance: BigInt(balance.addressBalance) + movable }),
					owner,
				],
			}),
		);
	};
}

function addRevocations(
	tx: Transaction,
	{ allowances }: { allowances: ReadonlyArray<PlaySessionAllowanceRef> },
) {
	for (const { capId, allowanceId, coinType } of allowances) {
		tx.add(
			revokeAllowance({
				typeArguments: [balanceType(coinType)],
				arguments: [capId, allowanceId],
			}),
		);
	}
}

/**
 * Owner, one signature: deletes the listed allowances, opens the session's terms, issues one
 * allowance per coin to the session key, seals the terms, then funds the address balance and the
 * session key's gas.
 */
export function buildOpenPlaySessionTransaction(
	options: WithClient<WithConfig<WithPartner<OpenPlaySessionOptions>>>,
): Transaction {
	const {
		client,
		config,
		owner,
		coins,
		expiresAtMs,
		metadata,
		partner,
		revoke = [],
		gasFloat,
		name = DEFAULT_SESSION_NAME,
	} = options;
	const playSession = resolvePlaySessionConfig(config);
	const session = normalizeSuiAddress(options.session);
	const entries = coins.map((coin) => ({ ...coin, coinType: normalizeStructTag(coin.coinType) }));
	if (
		entries.length === 0 ||
		new Set(entries.map(({ coinType }) => coinType)).size !== entries.length
	) {
		throw new TypeError('A play session needs at least one coin, each coin type once.');
	}
	const expiration = transactionAmount(expiresAtMs ?? Date.now() + DEFAULT_DURATION_MS);
	const tx = createBaseTransaction(options);
	const allowanceName = playSessionAllowanceName({ session, name });

	addRevocations(tx, { allowances: revoke });
	// The partner and any other attribution are pinned here: a session bet cannot carry them.
	const pinned = encodeBetMetadata({ metadata, partner });
	const terms = tx.add(
		openSession({
			package: playSession.packageId,
			arguments: [playSession.registryId, session, allowanceName, pinned.keys, pinned.values],
		}),
	);
	for (const { coinType, stakeLimit } of entries) {
		const limit = stakeLimit == null ? U256_MAX : transactionAmount(stakeLimit);
		if (limit === 0n) {
			throw new RangeError('A play session stake limit must be above 0.');
		}
		// The expiry already satisfies Sui's rule of an expiry or a rate limit.
		const rateLimit = tx.add(none({ typeArguments: [RateLimit.typeTag()] }));
		const proposal = tx.add(
			proposeForApp({
				typeArguments: [balanceType(coinType), playSession.appType],
				arguments: [allowanceName, session, limit, null, expiration, rateLimit],
			}),
		);
		tx.add(
			authorizeCoin({
				package: playSession.packageId,
				typeArguments: [coinType],
				arguments: [playSession.registryId, terms, proposal],
			}),
		);
	}
	tx.add(sealSession({ package: playSession.packageId, arguments: [terms] }));

	const float = gasFloat == null ? 0n : transactionAmount(gasFloat);
	for (const { coinType, deposit } of entries) {
		if (deposit == null) {
			tx.add(
				depositCoinObjects({
					client,
					owner: normalizeSuiAddress(owner),
					coinType,
					gasFloat: float,
				}),
			);
			continue;
		}
		const amount = transactionAmount(deposit);
		if (amount > 0n) {
			tx.add(
				sendFunds({
					typeArguments: [coinType],
					arguments: [tx.balance({ type: coinType, balance: amount }), normalizeSuiAddress(owner)],
				}),
			);
		}
	}
	if (float > 0n) {
		tx.add(
			sendFunds({
				typeArguments: [SUI_TYPE_ARG],
				arguments: [tx.balance({ type: SUI_TYPE_ARG, balance: float }), session],
			}),
		);
	}
	return tx;
}

/** Session key: stops each listed allowance and can send SUI back to the owner. */
export function buildEndPlaySessionTransaction(
	options: WithClient<WithConfig<EndPlaySessionOptions>>,
): Transaction {
	const { client, config, session, termsId, allowances, refund, gasBudget } = options;
	const playSession = resolvePlaySessionConfig(config);
	const tx = createBaseTransaction({ owner: session, gasBudget: gasBudget ?? END_GAS_BUDGET });
	for (const { coinType, allowanceId } of allowances) {
		tx.add(
			endSession({
				package: playSession.packageId,
				typeArguments: [normalizeStructTag(coinType)],
				arguments: [termsId, allowanceId],
			}),
		);
	}
	if (refund == null) {
		return tx;
	}
	const owner = normalizeSuiAddress(refund.owner);
	if (refund.amount != null) {
		addRefund({ tx, owner, amount: transactionAmount(refund.amount) });
		return tx;
	}
	tx.add(async (resolving: Transaction) => {
		const { balance } = await client.core.getBalance({
			owner: normalizeSuiAddress(session),
			coinType: SUI_TYPE_ARG,
		});
		const budget = BigInt(resolving.getData().gasData.budget ?? 0);
		addRefund({ tx: resolving, owner, amount: BigInt(balance.balance) - budget });
	});
	return tx;
}

function addRefund({ tx, owner, amount }: { tx: Transaction; owner: string; amount: bigint }) {
	if (amount <= 0n) {
		return;
	}
	tx.add(
		sendFunds({
			typeArguments: [SUI_TYPE_ARG],
			arguments: [tx.balance({ type: SUI_TYPE_ARG, balance: amount, useGasCoin: false }), owner],
		}),
	);
}

/** Owner: deletes the listed allowances, ending their sessions at once. */
export function buildRevokePlaySessionTransaction(options: RevokePlaySessionOptions): Transaction {
	const tx = createBaseTransaction(options);
	addRevocations(tx, { allowances: options.allowances });
	return tx;
}
