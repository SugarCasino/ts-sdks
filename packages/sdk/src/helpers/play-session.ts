// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs } from '@mysten/sui/bcs';
import { type ClientWithCoreApi, ObjectError, type SuiClientTypes } from '@mysten/sui/client';
import type { Transaction, TransactionArgument, TransactionResult } from '@mysten/sui/transactions';
import {
	deriveObjectID,
	normalizeStructTag,
	normalizeSuiAddress,
	parseStructTag,
} from '@mysten/sui/utils';
import { Allowance, AllowanceCap } from '../contracts/sui/allowance.js';
import type {
	FoundPlaySession,
	PlaySessionAllowance,
	PlaySessionAllowanceStatus,
	PlaySessionBetOptions,
	StandardGame,
	SugarConfig,
	WithSignal,
} from '../types/index.js';
import { optionalOptions } from './options.js';

const PLAY_SESSION_MODULE = 'play_session';
// Without its type parameter, to list the caps of every coin.
const ALLOWANCE_CAP_TYPE = normalizeStructTag(AllowanceCap.name.replace(/<.*>$/u, ''));
const OBJECTS_PER_READ = 50;
const ZERO_ADDRESS = normalizeSuiAddress('0x0');
/** The framework's shared `address_alias::AddressAliasState`. */
const ADDRESS_ALIAS_STATE_ID = '0xa';
/** A bet sent this close to the expiry can land after it, and the local clock can be late. */
const EXPIRY_MARGIN_MS = 60_000;

/**
 * `play_session::SessionTerms`, hand-written like the calls below.
 *
 * Shortcut: generate it with the other bindings once `play_session` is published.
 */
const SessionTerms = bcs.struct('SessionTerms', {
	id: bcs.Address,
	registry: bcs.Address,
	owner: bcs.Address,
	session: bcs.Address,
	pinned_keys: bcs.vector(bcs.string()),
	pinned_values: bcs.vector(bcs.vector(bcs.u8())),
	allowance_name: bcs.string(),
	coins: bcs.struct('VecSet', {
		contents: bcs.vector(bcs.struct('TypeName', { name: bcs.string() })),
	}),
});

/** Largest u256, the lifetime cap of an allowance without a stake limit: the cap is required. */
export const U256_MAX = (1n << 256n) - 1n;

/**
 * The game's own `play_with_session` arguments, between the round count and the metadata.
 *
 * Shortcut: play session calls are hand-written because the play session package and the upgraded
 * games are not on chain yet; generate them with the other bindings once they are.
 */
export const PLAY_SESSION_GAME_ARGUMENT_TYPES = {
	coinflip: ['bool'],
	keno: ['u8', 'vector<u8>'],
	limbo: ['u64', 'u64'],
	plinko: ['u8'],
	range: ['u64', 'u64', 'bool'],
	soccer: ['u8', 'u16', 'u8'],
	wheel: ['u8'],
} as const satisfies Record<StandardGame, ReadonlyArray<string>>;

export type ResolvedPlaySessionConfig = {
	packageId: string;
	registryId: string;
	/** `SugarPlay`, the app type the allowances are bound to. */
	appType: string;
	/** `SessionTerms`, as created objects report it. */
	termsType: string;
};

/** Play session ids of the config, or a `TypeError` naming what is missing. */
export function resolvePlaySessionConfig(config: SugarConfig): ResolvedPlaySessionConfig {
	const packageId = config.packageIds.playSession;
	const registryId = config.objectIds.playSessionRegistry;
	if (packageId == null || registryId == null) {
		throw new TypeError(
			'Play sessions need packageIds.playSession and objectIds.playSessionRegistry in the config.',
		);
	}
	// Types keep the address of the package version that first defined them.
	const originalPackageId = config.packageIds.playSessionOriginal ?? packageId;
	return {
		packageId,
		registryId,
		appType: normalizeStructTag(`${originalPackageId}::${PLAY_SESSION_MODULE}::SugarPlay`),
		termsType: normalizeStructTag(`${originalPackageId}::${PLAY_SESSION_MODULE}::SessionTerms`),
	};
}

/** Adds a call of the play session module. */
export function playSessionCall(
	tx: Transaction,
	playSession: ResolvedPlaySessionConfig,
	fn: string,
	{
		typeArguments = [],
		arguments: args,
	}: { typeArguments?: Array<string>; arguments: Array<TransactionArgument> },
): TransactionResult {
	return tx.moveCall({
		package: playSession.packageId,
		module: PLAY_SESSION_MODULE,
		function: fn,
		typeArguments,
		arguments: args,
	});
}

/**
 * The session key's `Stake<C>`: `amount` drawn from the owner's address balance through the
 * allowance, or a zero stake (`stake_none`) for a bet paid only by the owner's free bet.
 */
export function addPlaySessionStake(
	tx: Transaction,
	{
		playSession,
		session,
		owner,
		coinType,
		amount,
	}: {
		playSession: ResolvedPlaySessionConfig;
		session: PlaySessionBetOptions;
		owner: string;
		coinType: string;
		amount: bigint;
	},
): TransactionResult {
	const allowanceId = session.allowances.find(
		(candidate) => normalizeStructTag(candidate.coinType) === coinType,
	)?.allowanceId;
	if (allowanceId == null) {
		throw new Error(`The play session has no allowance for ${coinType}.`);
	}
	const registry = tx.object(playSession.registryId);
	const terms = tx.object(session.termsId);
	const allowance = tx.object(allowanceId);
	if (amount === 0n) {
		return playSessionCall(tx, playSession, 'stake_none', {
			typeArguments: [coinType],
			arguments: [registry, terms, allowance, tx.object.clock()],
		});
	}
	const withdrawal = tx.withdrawal({
		from: 'allowance',
		allowance: allowanceId,
		funder: normalizeSuiAddress(owner),
		amount,
		type: coinType,
	});
	return playSessionCall(tx, playSession, 'stake', {
		typeArguments: [coinType],
		arguments: [registry, terms, allowance, withdrawal, tx.object.clock()],
	});
}

/**
 * Whether another key may sign for `address`: `address_alias::enable` creates this derived object.
 * A read error other than a missing object rejects.
 */
export async function isAddressAliased(
	client: ClientWithCoreApi,
	{ address, signal }: WithSignal<{ address: string }>,
): Promise<boolean> {
	const { objects } = await client.core.getObjects({
		objectIds: [
			deriveObjectID(
				ADDRESS_ALIAS_STATE_ID,
				'0x2::address_alias::AliasKey',
				bcs.Address.serialize(address).toBytes(),
			),
		],
		...optionalOptions({ signal }),
	});
	const [alias] = objects;
	if (alias instanceof ObjectError && alias.reason !== 'unknown') {
		return false;
	}
	if (alias == null || alias instanceof Error) {
		throw alias ?? new Error(`Unable to read the address alias of ${address}.`);
	}
	return true;
}

/** The state of an allowance at `nowMs`: a paused session never reads as active. */
export function playSessionAllowanceStatus(
	{
		spender,
		stakeLimit,
		spent,
		expiresAtMs,
	}: Pick<PlaySessionAllowance, 'spender' | 'stakeLimit' | 'spent' | 'expiresAtMs'>,
	nowMs: number,
): PlaySessionAllowanceStatus {
	if (expiresAtMs != null && expiresAtMs <= nowMs + EXPIRY_MARGIN_MS) {
		return 'expired';
	}
	// Move requires remaining capacity even when the owner is only resuming a key.
	if (stakeLimit != null && spent >= stakeLimit) {
		return 'limit-reached';
	}
	return spender == null ? 'paused' : 'active';
}

/** `C` of `Allowance<Balance<C>>` or `AllowanceCap<Balance<C>>`, or null for another type. */
function allowanceCoinType(type: string): string | null {
	const balance = parseStructTag(type).typeParams[0];
	const coin =
		typeof balance === 'object' && balance.name === 'Balance' ? balance.typeParams[0] : null;
	return coin == null ? null : normalizeStructTag(coin);
}

/** The owner's play session allowances, found through the `AllowanceCap` objects the owner holds. */
export async function listPlaySessionAllowances(
	client: ClientWithCoreApi,
	{ owner, appType, signal }: WithSignal<{ owner: string; appType: string }>,
): Promise<Array<PlaySessionAllowance>> {
	const capByAllowance = new Map<string, { capId: string; openingDigest: string | null }>();
	let cursor: string | null = null;
	do {
		const page: SuiClientTypes.ListOwnedObjectsResponse<{
			content: true;
			previousTransaction: true;
		}> =
			// oxlint-disable-next-line no-await-in-loop -- Each page needs the previous page's cursor.
			await client.core.listOwnedObjects({
				owner: normalizeSuiAddress(owner),
				type: ALLOWANCE_CAP_TYPE,
				cursor,
				include: { content: true, previousTransaction: true },
				...optionalOptions({ signal }),
			});
		for (const cap of page.objects) {
			const { allowance } = AllowanceCap.parse(cap.content);
			// The opening created the cap and nothing changes it after.
			capByAllowance.set(normalizeSuiAddress(allowance), {
				capId: cap.objectId,
				openingDigest: cap.previousTransaction,
			});
		}
		cursor = page.hasNextPage ? page.cursor : null;
	} while (cursor != null);

	const allowanceIds = [...capByAllowance.keys()];
	const nowMs = Date.now();
	const pages = await Promise.all(
		Array.from({ length: Math.ceil(allowanceIds.length / OBJECTS_PER_READ) }, (_, index) =>
			client.core.getObjects({
				objectIds: allowanceIds.slice(index * OBJECTS_PER_READ, (index + 1) * OBJECTS_PER_READ),
				include: { content: true },
				...optionalOptions({ signal }),
			}),
		),
	);
	return pages.flatMap(({ objects }) =>
		objects.flatMap((object): Array<PlaySessionAllowance> => {
			if (object instanceof Error) {
				// Only a deleted or missing allowance is gone: another error must not read as an ended session.
				if (object instanceof ObjectError && object.reason !== 'unknown') {
					return [];
				}
				throw object;
			}
			const coinType = allowanceCoinType(object.type);
			const cap = capByAllowance.get(normalizeSuiAddress(object.objectId));
			const { settings, current_spend } = Allowance.parse(object.content);
			if (
				coinType == null ||
				cap?.openingDigest == null ||
				settings.app == null ||
				normalizeStructTag(settings.app.name) !== appType
			) {
				return [];
			}
			const spender = settings.spender == null ? null : normalizeSuiAddress(settings.spender);
			const lifetimeCap = settings.lifetime_cap == null ? null : BigInt(settings.lifetime_cap);
			const state = {
				spender: spender === ZERO_ADDRESS ? null : spender,
				stakeLimit: lifetimeCap === U256_MAX ? null : lifetimeCap,
				spent: BigInt(current_spend),
				expiresAtMs:
					settings.expiration_timestamp_ms == null
						? null
						: Number(settings.expiration_timestamp_ms),
			};
			return [
				{
					coinType,
					capId: cap.capId,
					allowanceId: object.objectId,
					status: playSessionAllowanceStatus(state, nowMs),
					...state,
					name: settings.name,
					openingDigest: cap.openingDigest,
				},
			];
		}),
	);
}

/** The `SessionTerms` object the opening transaction `digest` created. */
async function readPlaySessionTermsId(
	client: ClientWithCoreApi,
	{ digest, termsType, signal }: WithSignal<{ digest: string; termsType: string }>,
): Promise<string> {
	const result = await client.core.waitForTransaction({
		digest,
		include: { effects: true, objectTypes: true },
		...optionalOptions({ signal }),
	});
	if (result.$kind === 'FailedTransaction') {
		throw new Error(`Play session opening ${digest} failed.`);
	}
	const { effects, objectTypes } = result.Transaction;
	const terms = effects.changedObjects.find(({ objectId, idOperation }) => {
		const type = objectTypes[objectId];
		return idOperation === 'Created' && type != null && normalizeStructTag(type) === termsType;
	});
	if (terms == null) {
		throw new Error(`Transaction ${digest} opened no play session.`);
	}
	return terms.objectId;
}

/** The session key of the terms the opening transaction `digest` created. */
async function readPlaySessionTerms(
	client: ClientWithCoreApi,
	{ digest, termsType, signal }: WithSignal<{ digest: string; termsType: string }>,
): Promise<{ termsId: string; session: string }> {
	const termsId = await readPlaySessionTermsId(client, { digest, termsType, signal });
	const { object } = await client.core.getObject({
		objectId: termsId,
		include: { content: true },
		...optionalOptions({ signal }),
	});
	return { termsId, session: normalizeSuiAddress(SessionTerms.parse(object.content).session) };
}

/**
 * The owner's live or paused session for the session key `session`, found from the owner's
 * allowances, or null when it was revoked. The terms come from the opening transaction of its
 * caps.
 */
export async function findPlaySession(
	client: ClientWithCoreApi,
	{
		owner,
		session,
		appType,
		termsType,
		signal,
	}: WithSignal<{
		owner: string;
		session: string;
		appType: string;
		termsType: string;
	}>,
): Promise<FoundPlaySession | null> {
	const spender = normalizeSuiAddress(session);
	const allowances = await listPlaySessionAllowances(client, { owner, appType, signal });
	const live = allowances.find((allowance) => allowance.spender === spender);
	let opening =
		live == null
			? null
			: {
					digest: live.openingDigest,
					termsId: await readPlaySessionTermsId(client, {
						digest: live.openingDigest,
						termsType,
						signal,
					}),
				};
	if (opening == null) {
		// A paused allowance has no spender: only its terms name the session key.
		const digests = [
			...new Set(
				allowances.filter((allowance) => allowance.spender == null).map((a) => a.openingDigest),
			),
		];
		const terms = await Promise.all(
			digests.map(async (digest) => ({
				digest,
				...(await readPlaySessionTerms(client, { digest, termsType, signal })),
			})),
		);
		opening = terms.find((candidate) => candidate.session === spender) ?? null;
	}
	if (opening == null) {
		return null;
	}
	const { digest, termsId } = opening;
	const own = allowances.filter((allowance) => allowance.openingDigest === digest);
	const [first] = own;
	if (first == null) {
		return null;
	}
	return {
		termsId,
		allowances: own,
		expiresAtMs: first.expiresAtMs,
		name: first.name,
	};
}
