// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import { normalizeStructTag, normalizeSuiAddress, SUI_TYPE_ARG } from '@mysten/sui/utils';
import { none } from '../contracts/stdlib/option.js';
import { proposeForApp, RateLimit, revoke as revokeAllowance } from '../contracts/sui/allowance.js';
import { Balance } from '../contracts/sui/balance.js';
import { sendFunds } from '../contracts/sui/coin.js';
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

/** Session length when `expiresAtMs` is omitted: every session ends. */
const DEFAULT_DURATION_MS = 86_400_000;
const ALLOWANCE_NAME = 'Sugar play session';

const balanceType = (coinType: string) =>
	normalizeStructTag(Balance.typeTag({ typeArguments: [coinType] }));

function addRevocations(tx: Transaction, allowances: ReadonlyArray<PlaySessionAllowanceRef>) {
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
	const expiration = transactionAmount(expiresAtMs ?? Date.now() + DEFAULT_DURATION_MS);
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
		// The expiry already satisfies Sui's rule of an expiry or a rate limit.
		const rateLimit = tx.add(none({ typeArguments: [RateLimit.typeTag()] }));
		const proposal = tx.add(
			proposeForApp({
				typeArguments: [balanceType(coinType), playSession.appType],
				arguments: [ALLOWANCE_NAME, session, limit, null, expiration, rateLimit],
			}),
		);
		playSessionCall(tx, playSession, 'authorize_coin', {
			typeArguments: [coinType],
			arguments: [registry, terms, proposal, tx.object.clock()],
		});
	}
	playSessionCall(tx, playSession, 'seal_session', { arguments: [terms] });

	for (const { coinType, deposit } of entries) {
		const amount = deposit == null ? 0n : transactionAmount(deposit);
		if (amount > 0n) {
			tx.add(
				sendFunds({
					typeArguments: [coinType],
					arguments: [tx.coin({ type: coinType, balance: amount }), normalizeSuiAddress(owner)],
				}),
			);
		}
	}
	const float = gasFloat == null ? 0n : transactionAmount(gasFloat);
	if (float > 0n) {
		tx.add(
			sendFunds({
				typeArguments: [SUI_TYPE_ARG],
				arguments: [tx.coin({ type: SUI_TYPE_ARG, balance: float }), session],
			}),
		);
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
		tx.add(
			sendFunds({
				typeArguments: [SUI_TYPE_ARG],
				arguments: [
					tx.coin({ type: SUI_TYPE_ARG, balance: amount, useGasCoin: false }),
					normalizeSuiAddress(refund.owner),
				],
			}),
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
