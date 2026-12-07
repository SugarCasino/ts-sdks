// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction, TransactionArgument } from '@mysten/sui/transactions';
import { normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import { encodeBetMetadata } from '../helpers/metadata.js';
import { playSessionCall, resolvePlaySessionConfig, U256_MAX } from '../helpers/play-session.js';
import type {
	EndPlaySessionOptions,
	OpenPlaySessionOptions,
	PlaySessionAllowanceRef,
	RevokePlaySessionOptions,
	WithConfig,
	WithPartner,
} from '../types/index.js';
import { createBaseTransaction, transactionAmount } from './shared.js';

const SUI_TYPE = normalizeStructTag('0x2::sui::SUI');
const DAY_MS = 86_400_000n;
const ALLOWANCE_NAME = 'Sugar play session';
const RATE_LIMIT_TYPE = '0x2::allowance::RateLimit';

const balanceType = (coinType: string) => normalizeStructTag(`0x2::balance::Balance<${coinType}>`);

/** Sends a coin to the address balance of `recipient`. */
function sendFunds(
	tx: Transaction,
	coinType: string,
	coin: TransactionArgument,
	recipient: string,
) {
	tx.moveCall({
		target: '0x2::coin::send_funds',
		typeArguments: [coinType],
		arguments: [coin, tx.pure.address(recipient)],
	});
}

function addRevocations(tx: Transaction, allowances: ReadonlyArray<PlaySessionAllowanceRef>) {
	for (const { capId, allowanceId, coinType } of allowances) {
		tx.moveCall({
			target: '0x2::allowance::revoke',
			typeArguments: [balanceType(normalizeStructTag(coinType))],
			arguments: [tx.object(capId), tx.object(allowanceId)],
		});
	}
}

/**
 * Owner, one signature: deletes the listed allowances, opens the session's terms, issues one
 * allowance per coin to the session key, seals the terms, then optionally funds the address balance
 * and the session key's gas.
 */
export function buildOpenPlaySessionTransaction(
	options: WithConfig<WithPartner<OpenPlaySessionOptions>>,
): Transaction {
	const { config, owner, coins, expiresAtMs, metadata, partner, revoke = [], gasFloat } = options;
	const playSession = resolvePlaySessionConfig(config);
	const session = normalizeSuiAddress(options.session);
	const entries = coins.map((coin) => ({ ...coin, coinType: normalizeStructTag(coin.coinType) }));
	if (
		entries.length === 0 ||
		new Set(entries.map(({ coinType }) => coinType)).size !== entries.length
	) {
		throw new TypeError('A play session needs at least one coin, each coin type once.');
	}
	const expiration = expiresAtMs == null ? null : transactionAmount(expiresAtMs);
	const tx = createBaseTransaction(options);
	const registry = tx.object(playSession.registryId);

	addRevocations(tx, revoke);
	// The partner and any other attribution are pinned here: a session bet cannot carry them.
	const pinned = encodeBetMetadata({ metadata, partner });
	const terms = playSessionCall(tx, playSession, 'open_session', {
		arguments: [
			registry,
			tx.pure.address(session),
			tx.pure.vector('string', pinned.keys),
			tx.pure.vector('vector<u8>', pinned.values),
		],
	});
	for (const { coinType, stakeLimit } of entries) {
		const limit = stakeLimit == null ? U256_MAX : transactionAmount(stakeLimit);
		if (limit === 0n) {
			throw new RangeError('A play session stake limit must be above 0.');
		}
		// Sui rejects an allowance with neither expiry nor rate limit: without expiry, add one that never binds.
		const rateLimit =
			expiration == null
				? tx.moveCall({
						target: '0x1::option::some',
						typeArguments: [RATE_LIMIT_TYPE],
						arguments: [
							tx.moveCall({
								target: '0x2::allowance::periodic_rate_limit',
								arguments: [tx.pure.u64(DAY_MS), tx.pure.u256(U256_MAX)],
							}),
						],
					})
				: tx.moveCall({ target: '0x1::option::none', typeArguments: [RATE_LIMIT_TYPE] });
		const proposal = tx.moveCall({
			target: '0x2::allowance::propose_for_app',
			typeArguments: [balanceType(coinType), playSession.appType],
			arguments: [
				tx.pure.string(ALLOWANCE_NAME),
				tx.pure.address(session),
				tx.pure.option('u256', limit),
				tx.pure.option('u64', null),
				tx.pure.option('u64', expiration),
				rateLimit,
			],
		});
		playSessionCall(tx, playSession, 'authorize_coin', {
			typeArguments: [coinType],
			arguments: [registry, terms, proposal, tx.object.clock()],
		});
	}
	playSessionCall(tx, playSession, 'seal_session', { arguments: [terms] });

	for (const { coinType, deposit } of entries) {
		const amount = deposit == null ? 0n : transactionAmount(deposit);
		if (amount > 0n) {
			sendFunds(
				tx,
				coinType,
				tx.coin({ type: coinType, balance: amount }),
				normalizeSuiAddress(owner),
			);
		}
	}
	const float = gasFloat == null ? 0n : transactionAmount(gasFloat);
	if (float > 0n) {
		sendFunds(tx, SUI_TYPE, tx.coin({ type: SUI_TYPE, balance: float }), session);
	}
	return tx;
}

/** Session key: stops each listed allowance and can send SUI back to the owner. */
export function buildEndPlaySessionTransaction(
	options: WithConfig<EndPlaySessionOptions>,
): Transaction {
	const { config, session, termsId, allowances, refund, gasBudget } = options;
	const playSession = resolvePlaySessionConfig(config);
	const tx = createBaseTransaction({ owner: session, gasBudget });
	for (const { coinType, allowanceId } of allowances) {
		playSessionCall(tx, playSession, 'end_session', {
			typeArguments: [normalizeStructTag(coinType)],
			arguments: [tx.object(termsId), tx.object(allowanceId)],
		});
	}
	const amount = refund == null ? 0n : transactionAmount(refund.amount);
	if (refund != null && amount > 0n) {
		sendFunds(
			tx,
			SUI_TYPE,
			tx.coin({ type: SUI_TYPE, balance: amount, useGasCoin: false }),
			normalizeSuiAddress(refund.owner),
		);
	}
	return tx;
}

/** Owner: deletes the listed allowances, ending their sessions at once. */
export function buildRevokePlaySessionTransaction(options: RevokePlaySessionOptions): Transaction {
	const tx = createBaseTransaction(options);
	addRevocations(tx, options.allowances);
	return tx;
}
