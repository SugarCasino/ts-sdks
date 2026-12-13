// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import type { Transaction } from '@mysten/sui/transactions';
import { normalizeStructTag, normalizeSuiAddress, SUI_TYPE_ARG } from '@mysten/sui/utils';
import { none } from '../contracts/stdlib/option.js';
import { proposeForApp, RateLimit, revoke as revokeAllowance } from '../contracts/sui/allowance.js';
import { Balance, sendFunds } from '../contracts/sui/balance.js';
import { resolveSupportedCoin } from '../helpers/config.js';
import { encodeBetMetadata } from '../helpers/metadata.js';
import { playSessionCall, resolvePlaySessionConfig, U256_MAX } from '../helpers/play-session.js';
import type {
	EndPlaySessionOptions,
	OpenPlaySessionOptions,
	PausePlaySessionOptions,
	PlaySessionAllowanceRef,
	ResumePlaySessionOptions,
	RevokePlaySessionOptions,
	WithClient,
	WithConfig,
	WithPartner,
} from '../types/index.js';
import { createBaseTransaction, transactionAmount } from './shared.js';

/** Gas budget of `end`: what it leaves unspent stays on the session key. */
const END_GAS_BUDGET = 20_000_000n;
/** Longest session `play_session` accepts (`EExpiryTooLate`). */
const MAX_DURATION_MS = 90 * 86_400_000;
const DEFAULT_DURATION_MS = 30 * 86_400_000;
/** Longest allowance name the framework accepts, in UTF-8 bytes. */
const MAX_ALLOWANCE_NAME_BYTES = 128;
const MAX_PINNED_PAIRS = 8;
const MAX_METADATA_VALUE_BYTES = 64;
/** Pinned metadata keys `play_session` accepts (`EInvalidMetadataKey`): 1 to 64 of `[a-z0-9_]`. */
const METADATA_KEY_PATTERN = /^[a-z0-9_]{1,64}$/u;
/**
 * `play_session` adds this key to every session bet and refuses it as a pinned key
 * (`EReservedMetadataKey`).
 */
const SESSION_BET_METADATA_KEY = 'play_session';
const SUI_COIN_TYPE = normalizeStructTag(SUI_TYPE_ARG);

/** Bind each opening to the session address and a fresh 16-byte suffix. */
function randomAllowanceName(prefix: string) {
	const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
	return `${prefix}${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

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
	} = options;
	const session = normalizeSuiAddress(options.session);
	const prefix = session.slice(2);
	const allowanceName = options.allowanceName ?? randomAllowanceName(prefix);
	if (
		!allowanceName.startsWith(prefix) ||
		new TextEncoder().encode(allowanceName).length > MAX_ALLOWANCE_NAME_BYTES
	) {
		throw new RangeError(
			'The allowance name must start with the session address without 0x and fit in 128 bytes.',
		);
	}
	const playSession = resolvePlaySessionConfig(config);
	// Only configured coins: an allowance in another coin could never stake.
	const entries = coins.map((coin) => {
		resolveSupportedCoin({ config, coinType: coin.coinType });
		return { ...coin, coinType: normalizeStructTag(coin.coinType) };
	});
	if (
		entries.length === 0 ||
		new Set(entries.map(({ coinType }) => coinType)).size !== entries.length
	) {
		throw new TypeError('A play session needs at least one coin, each coin type once.');
	}
	const nowMs = Date.now();
	const expiration = transactionAmount(expiresAtMs ?? nowMs + DEFAULT_DURATION_MS);
	if (expiration <= BigInt(nowMs) || expiration > BigInt(nowMs + MAX_DURATION_MS)) {
		throw new RangeError('A play session must expire in the future, within 90 days.');
	}
	const tx = createBaseTransaction(options);
	const registry = tx.object(playSession.registryId);

	addRevocations(tx, { allowances: revoke });
	// The partner and any other attribution are pinned here: a session bet cannot carry them.
	const pinned = encodeBetMetadata({ metadata, partner });
	if (pinned.keys.length > MAX_PINNED_PAIRS) {
		throw new RangeError('A session supports at most 8 pinned pairs including the partner.');
	}
	if (pinned.values.some((value) => value.length > MAX_METADATA_VALUE_BYTES)) {
		throw new RangeError('Each pinned metadata value must fit in 64 bytes.');
	}
	for (const key of pinned.keys) {
		if (!METADATA_KEY_PATTERN.test(key)) {
			throw new TypeError(`Pinned metadata key "${key}" must be 1 to 64 of a-z, 0-9 and _.`);
		}
		if (key === SESSION_BET_METADATA_KEY) {
			throw new TypeError(`Metadata key "${key}" is reserved: every session bet carries it.`);
		}
	}
	const terms = playSessionCall(tx, playSession, 'open_session', {
		arguments: [
			registry,
			tx.pure.address(session),
			tx.pure.string(allowanceName),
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
				arguments: [allowanceName, session, limit, null, expiration, rateLimit],
			}),
		);
		playSessionCall(tx, playSession, 'authorize_coin', {
			typeArguments: [coinType],
			arguments: [registry, terms, proposal, tx.object.clock()],
		});
	}
	playSessionCall(tx, playSession, 'seal_session', { arguments: [terms] });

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

/** Session key: pauses each listed allowance and can send SUI back to the owner. */
export function buildEndPlaySessionTransaction(
	options: WithClient<WithConfig<EndPlaySessionOptions>>,
): Transaction {
	const { client, config, session, termsId, allowances, refund, gasBudget } = options;
	const playSession = resolvePlaySessionConfig(config);
	const tx = createBaseTransaction({ owner: session, gasBudget: gasBudget ?? END_GAS_BUDGET });
	for (const { coinType, allowanceId } of allowances) {
		playSessionCall(tx, playSession, 'end_session', {
			typeArguments: [normalizeStructTag(coinType)],
			arguments: [tx.object(termsId), tx.object(allowanceId)],
		});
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

/** Owner: pauses the listed allowances of the session, as `end` does from the session key. */
export function buildPausePlaySessionTransaction(
	options: WithConfig<PausePlaySessionOptions>,
): Transaction {
	const playSession = resolvePlaySessionConfig(options.config);
	const tx = createBaseTransaction(options);
	for (const { coinType, allowanceId } of options.allowances) {
		playSessionCall(tx, playSession, 'pause_session', {
			typeArguments: [normalizeStructTag(coinType)],
			arguments: [tx.object(options.termsId), tx.object(allowanceId)],
		});
	}
	return tx;
}

/**
 * Owner: gives the session key back the listed allowances of a paused session. `play_session`
 * refuses an expired or used-up allowance.
 */
export function buildResumePlaySessionTransaction(
	options: WithConfig<ResumePlaySessionOptions>,
): Transaction {
	const playSession = resolvePlaySessionConfig(options.config);
	const tx = createBaseTransaction(options);
	const registry = tx.object(playSession.registryId);
	for (const { coinType, allowanceId } of options.allowances) {
		playSessionCall(tx, playSession, 'resume_session', {
			typeArguments: [normalizeStructTag(coinType)],
			arguments: [registry, tx.object(options.termsId), tx.object(allowanceId), tx.object.clock()],
		});
	}
	return tx;
}
