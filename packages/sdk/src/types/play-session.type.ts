// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { BetMetadataInput } from './bet-metadata.type.js';
import type { TransactionSenderOptions, WithCoinType } from './transaction-options.type.js';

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

/** A coin the session may stake. */
export type PlaySessionCoinOptions = WithCoinType<{
	/** Most the session may stake in this coin over its life, in base units. Omit for no limit. */
	stakeLimit?: number | bigint | undefined;
	/**
	 * Makes sure the owner's address balance holds at least this amount, moving coin objects of this
	 * type into it when it holds less. Session stakes draw only from the address balance. Defaults to
	 * moving every coin object of this type, except the SUI that pays this transaction's gas and the
	 * gas float. `0` moves nothing.
	 */
	deposit?: number | bigint | undefined;
}>;

/** One of the owner's play session allowances and the cap that revokes it. */
export type PlaySessionAllowanceRef = PlaySessionCoinAllowance & { capId: string };

export type OpenPlaySessionOptions = TransactionSenderOptions & {
	/** Address of the session key. It must differ from `owner`. */
	session: string;
	/** One allowance per coin type. */
	coins: Array<PlaySessionCoinOptions>;
	/**
	 * When the session's allowances stop working, in milliseconds since the Unix epoch, at most 90
	 * days from now. The default duration is 30 days.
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
	/**
	 * Unique name for this opening, up to 128 UTF-8 bytes. Start with the normalized session address
	 * without 0x. The default adds a fresh 32-character hexadecimal suffix.
	 */
	allowanceName?: string | undefined;
};

export type EndPlaySessionOptions = {
	/** Address of the session key, the transaction sender. */
	session: string;
	termsId: string;
	/** The session's allowances to end. */
	allowances: Array<PlaySessionCoinAllowance>;
	/**
	 * SUI the session key sends back to the owner, in MIST. Without `amount`, all of the session
	 * key's SUI but the gas budget, read when the transaction is built.
	 */
	refund?: { owner: string; amount?: number | bigint | undefined } | undefined;
	/** Defaults to 0.02 SUI: whatever this transaction does not spend of it stays on the session key. */
	gasBudget?: TransactionSenderOptions['gasBudget'];
};

export type RevokePlaySessionOptions = TransactionSenderOptions & {
	allowances: Array<PlaySessionAllowanceRef>;
};

/** Owner: the session and the allowances to pause or resume. */
export type PausePlaySessionOptions = TransactionSenderOptions & {
	termsId: string;
	allowances: Array<PlaySessionCoinAllowance>;
};

export type ResumePlaySessionOptions = PausePlaySessionOptions;

/**
 * Check for `expired` first (one minute ahead, so that a bet still lands in time), then
 * `limit-reached`, then `paused` (spender `0x0`). Otherwise the allowance is `active`.
 */
export type PlaySessionAllowanceStatus = 'active' | 'paused' | 'expired' | 'limit-reached';

/** A play session allowance of the owner, live or paused. */
export type PlaySessionAllowance = PlaySessionAllowanceRef & {
	status: PlaySessionAllowanceStatus;
	/** The session key allowed to spend it, `null` while the session is paused. */
	spender: string | null;
	/** Most it may stake over its life, `null` for no limit. */
	stakeLimit: bigint | null;
	/** What it has staked so far. */
	spent: bigint;
	expiresAtMs: number | null;
	/** The name given when the session opened. */
	name: string;
	/** Digest of the transaction that opened the session, the last one to touch its cap. */
	openingDigest: string;
};

/** A live or paused session found from the owner's allowances. */
export type FoundPlaySession = {
	termsId: string;
	allowances: Array<PlaySessionAllowance>;
	/** When its allowances stop working, `null` without an expiry. */
	expiresAtMs: number | null;
	/** The allowance name given when the session opened. */
	name: string;
};
