// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import type { Transaction } from '@mysten/sui/transactions';
import { normalizeStructTag, normalizeSuiAddress, SUI_TYPE_ARG } from '@mysten/sui/utils';
import {
	authorizeCoin,
	endSession,
	openSession,
	pauseSession,
	resumeSession,
	sealSession,
} from '../contracts/play-session/play_session.js';
import { none } from '../contracts/stdlib/option.js';
import { proposeForApp, RateLimit, revoke as revokeAllowance } from '../contracts/sui/allowance.js';
import { Balance, sendFunds } from '../contracts/sui/balance.js';
import { resolveSupportedCoin } from '../helpers/config.js';
import { encodePinnedMetadata } from '../helpers/metadata.js';
import {
	resolveAllowanceName,
	resolvePlaySessionConfig,
	U256_MAX,
} from '../helpers/play-session.js';
import type {
	EndPlaySessionOptions,
	OpenPlaySessionOptions,
	PausePlaySessionOptions,
	PlaySessionAllowanceRef,
	PlaySessionCoinAllowance,
	PlaySessionCoinOptions,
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
const SUI_COIN_TYPE = normalizeStructTag(SUI_TYPE_ARG);

function balanceType(coinType: string) {
	return normalizeStructTag(Balance.typeTag({ typeArguments: [coinType] }));
}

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

function addRevocations({
	tx,
	allowances,
}: {
	tx: Transaction;
	allowances: ReadonlyArray<PlaySessionAllowanceRef>;
}) {
	for (const { capId, allowanceId, coinType } of allowances) {
		tx.add(
			revokeAllowance({
				typeArguments: [balanceType(coinType)],
				arguments: [capId, allowanceId],
			}),
		);
	}
}

/** Calls `moveCall` for each listed allowance of the session. */
function addAllowanceCalls({
	tx,
	packageId,
	termsId,
	allowances,
	moveCall,
}: {
	tx: Transaction;
	packageId: string;
	termsId: string;
	allowances: ReadonlyArray<PlaySessionCoinAllowance>;
	moveCall: (options: {
		package: string;
		typeArguments: [string];
		arguments: [string, string];
	}) => ReturnType<typeof pauseSession>;
}) {
	for (const { coinType, allowanceId } of allowances) {
		tx.add(
			moveCall({
				package: packageId,
				typeArguments: [normalizeStructTag(coinType)],
				arguments: [termsId, allowanceId],
			}),
		);
	}
}

/** Only configured coins: an allowance in another coin could never stake. */
function resolveSessionCoins({
	config,
	coins,
}: WithConfig<{ coins: Array<PlaySessionCoinOptions> }>): Array<PlaySessionCoinOptions> {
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
	return entries;
}

function resolveExpiration(expiresAtMs: OpenPlaySessionOptions['expiresAtMs']): bigint {
	const nowMs = Date.now();
	const expiration = transactionAmount(expiresAtMs ?? nowMs + DEFAULT_DURATION_MS);
	if (expiration <= BigInt(nowMs) || expiration > BigInt(nowMs + MAX_DURATION_MS)) {
		throw new RangeError('A play session must expire in the future, within 90 days.');
	}
	return expiration;
}

/** Funds the owner's address balance in each coin, then the session key's gas. */
function addSessionFunding({
	tx,
	client,
	owner,
	session,
	coins,
	gasFloat,
}: WithClient<Pick<OpenPlaySessionOptions, 'owner' | 'session' | 'coins' | 'gasFloat'>> & {
	tx: Transaction;
}) {
	const ownerAddress = normalizeSuiAddress(owner);
	const float = gasFloat == null ? 0n : transactionAmount(gasFloat);
	for (const { coinType, deposit } of coins) {
		if (deposit == null) {
			tx.add(depositCoinObjects({ client, owner: ownerAddress, coinType, gasFloat: float }));
			continue;
		}
		const amount = transactionAmount(deposit);
		if (amount > 0n) {
			tx.add(
				sendFunds({
					typeArguments: [coinType],
					arguments: [tx.balance({ type: coinType, balance: amount }), ownerAddress],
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
	const allowanceName = resolveAllowanceName({ session, allowanceName: options.allowanceName });
	const playSession = resolvePlaySessionConfig(config);
	const entries = resolveSessionCoins({ config, coins });
	const expiration = resolveExpiration(expiresAtMs);
	const tx = createBaseTransaction(options);

	addRevocations({ tx, allowances: revoke });
	// The partner and any other attribution are pinned here: a session bet cannot carry them.
	const pinned = encodePinnedMetadata({ metadata, partner });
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

	addSessionFunding({ tx, client, owner, session, coins: entries, gasFloat });
	return tx;
}

/** Session key: pauses each listed allowance and can send SUI back to the owner. */
export function buildEndPlaySessionTransaction(
	options: WithClient<WithConfig<EndPlaySessionOptions>>,
): Transaction {
	const { client, config, session, termsId, allowances, refund, gasBudget } = options;
	const { packageId } = resolvePlaySessionConfig(config);
	const tx = createBaseTransaction({ owner: session, gasBudget: gasBudget ?? END_GAS_BUDGET });
	addAllowanceCalls({ tx, packageId, termsId, allowances, moveCall: endSession });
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
	addRevocations({ tx, allowances: options.allowances });
	return tx;
}

/** Owner: pauses the listed allowances of the session, as `end` does from the session key. */
export function buildPausePlaySessionTransaction(
	options: WithConfig<PausePlaySessionOptions>,
): Transaction {
	const { packageId } = resolvePlaySessionConfig(options.config);
	const tx = createBaseTransaction(options);
	addAllowanceCalls({ ...options, tx, packageId, moveCall: pauseSession });
	return tx;
}

/**
 * Owner: gives the session key back the listed allowances of a paused session. `play_session`
 * refuses an expired or used-up allowance.
 */
export function buildResumePlaySessionTransaction(
	options: WithConfig<ResumePlaySessionOptions>,
): Transaction {
	const { packageId, registryId } = resolvePlaySessionConfig(options.config);
	const tx = createBaseTransaction(options);
	addAllowanceCalls({
		...options,
		tx,
		packageId,
		moveCall: (call) => resumeSession({ ...call, arguments: [registryId, ...call.arguments] }),
	});
	return tx;
}
