// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { BetMetadataInput } from './bet-metadata.type.js';
import type { TransactionSenderOptions, WithCoinType } from './transaction-options.type.js';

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
	 * The session's allowances, as `getOpenedPlaySession` returns them. The bet spends the one of its
	 * coin type.
	 */
	allowances: Array<WithCoinType<{ allowanceId: string }>>;
};

/** A coin the session may stake. */
export type PlaySessionCoinOptions = WithCoinType<{
	/** Most the session may stake in this coin over its life, in base units. Omit for no limit. */
	stakeLimit?: number | bigint | undefined;
	/**
	 * Makes sure the owner's address balance holds at least this amount, moving coin objects of this
	 * type into it when it holds less. Session stakes draw only from the address balance.
	 */
	deposit?: number | bigint | undefined;
}>;

/** One of the owner's play session allowances and the cap that revokes it. */
export type PlaySessionAllowanceRef = WithCoinType<{
	capId: string;
	allowanceId: string;
}>;

export type OpenPlaySessionOptions = TransactionSenderOptions & {
	/** Address of the session key. It must differ from `owner`. */
	session: string;
	/** One allowance per coin type. */
	coins: Array<PlaySessionCoinOptions>;
	/**
	 * When the session's allowances stop working, in milliseconds since the Unix epoch. Defaults to
	 * one day from now: every session ends.
	 */
	expiresAtMs?: number | bigint | undefined;
	/**
	 * Pairs added to every bet of the session, encoded like bet metadata. The extension's `partner`
	 * is added too: a session bet cannot carry it itself.
	 */
	metadata?: BetMetadataInput | undefined;
	/** Earlier play session allowances of the owner to delete in the same transaction. */
	revoke?: Array<PlaySessionAllowanceRef> | undefined;
	/** SUI sent to the session address so that it can pay gas, in MIST. */
	gasFloat?: number | bigint | undefined;
};

export type EndPlaySessionOptions = {
	/** Address of the session key, the transaction sender. */
	session: string;
	termsId: string;
	/** The session's allowances to end. */
	allowances: Array<WithCoinType<{ allowanceId: string }>>;
	/** SUI the session key sends back to the owner, in MIST. Keep enough for this transaction's gas. */
	refund?: { owner: string; amount: number | bigint } | undefined;
	gasBudget?: TransactionSenderOptions['gasBudget'];
};

export type RevokePlaySessionOptions = TransactionSenderOptions & {
	allowances: Array<PlaySessionAllowanceRef>;
};

/** A play session allowance of the owner, live or ended. */
export type PlaySessionAllowance = PlaySessionAllowanceRef & {
	/** The session key allowed to spend it, `null` once the session has ended. */
	spender: string | null;
	/** Most it may stake over its life, `null` for no limit. */
	stakeLimit: bigint | null;
	/** What it has staked so far. */
	spent: bigint;
	expiresAtMs: number | null;
};

/** What a session opening created, read from its transaction. */
export type OpenedPlaySession = {
	termsId: string;
	allowances: Array<PlaySessionAllowanceRef>;
};
