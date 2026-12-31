// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { type ClientWithCoreApi, ObjectError } from '@mysten/sui/client';
import {
	normalizeStructTag,
	normalizeSuiAddress,
	SUI_FRAMEWORK_ADDRESS,
	SUI_TYPE_ARG,
} from '@mysten/sui/utils';
import { describe, expect, it, vi } from 'vitest';
import { Allowance, AllowanceCap } from '../../../src/contracts/sui/allowance.js';
import {
	findPlaySession,
	listPlaySessionAllowances,
	playSessionAllowanceStatus,
	resolvePlaySessionConfig,
	U256_MAX,
} from '../../../src/helpers/play-session.js';
import { mockCoreClient, TEST_CONFIG } from '../../utils.js';

const address = (fill: string) => normalizeSuiAddress(`0x${fill.repeat(64)}`);
const OWNER = address('a');
const SESSION_KEY = address('b');
const PLAY_SESSION = address('1');
const APP_TYPE = normalizeStructTag(`${PLAY_SESSION}::play_session::SugarPlay`);
const TERMS_TYPE = normalizeStructTag(`${PLAY_SESSION}::play_session::SessionTerms`);
const ALLOWANCE_TYPE = `${SUI_FRAMEWORK_ADDRESS}::allowance::Allowance<${SUI_FRAMEWORK_ADDRESS}::balance::Balance<${SUI_TYPE_ARG}>>`;
const LIVE = address('d');
const PAUSED = address('e');
const PAUSED_KEY = address('2');
const LIVE_NAME = `${SESSION_KEY.slice(2)}${'0'.repeat(32)}`;
const PAUSED_NAME = `${PAUSED_KEY.slice(2)}${'0'.repeat(32)}`;

/** An opening transaction that created terms, their allowance and its cap. */
const OPENING = {
	$kind: 'Transaction',
	Transaction: {
		effects: {
			changedObjects: [
				{ objectId: address('9'), idOperation: 'None' },
				{ objectId: LIVE, idOperation: 'Created' },
				{ objectId: address('c'), idOperation: 'Created' },
			],
		},
		objectTypes: {
			// Terms the transaction only read are not the ones it opened.
			[address('9')]: TERMS_TYPE,
			[LIVE]: ALLOWANCE_TYPE,
			[address('c')]: TERMS_TYPE,
		},
	},
};

function allowanceContent({
	app,
	spender,
	lifetimeCap,
	name = LIVE_NAME,
	expiresAtMs = 1_900_000_000_000n,
}: {
	app: string;
	spender: string;
	lifetimeCap: bigint | null;
	name?: string;
	expiresAtMs?: bigint;
}) {
	return Allowance.serialize({
		id: address('0'),
		settings: {
			funder: OWNER,
			spender,
			app: { name: app.slice(2) },
			lifetime_cap: lifetimeCap,
			start_timestamp_ms: null,
			expiration_timestamp_ms: expiresAtMs,
			rate_limit: null,
			name,
		},
		current_spend: 40n,
	}).toBytes();
}

/** An owner with a live session allowance, a paused one and one bound to another app. */
function ownerAllowances() {
	const live = LIVE;
	const ended = PAUSED;
	const foreign = address('f');
	const capOf = (allowance: string) =>
		AllowanceCap.serialize({ id: address('0'), allowance }).toBytes();
	const listOwnedObjects = vi.fn<(options: unknown) => Promise<unknown>>().mockResolvedValue({
		objects: [live, ended, foreign].map((allowance, index) => ({
			objectId: address(String(index + 6)),
			content: capOf(allowance),
			previousTransaction: `opening-${index}`,
		})),
		hasNextPage: false,
		cursor: null,
	});
	const getObjects = vi.fn<(options: unknown) => Promise<unknown>>().mockResolvedValue({
		objects: [
			{
				objectId: live,
				type: ALLOWANCE_TYPE,
				content: allowanceContent({ app: APP_TYPE, spender: SESSION_KEY, lifetimeCap: 1_000n }),
			},
			{
				objectId: ended,
				type: ALLOWANCE_TYPE,
				content: allowanceContent({
					app: APP_TYPE,
					spender: address('0'),
					// What `open` stores without a stake limit.
					lifetimeCap: U256_MAX,
					name: PAUSED_NAME,
				}),
			},
			{
				objectId: foreign,
				type: ALLOWANCE_TYPE,
				content: allowanceContent({
					app: normalizeStructTag(`${address('4')}::other::App`),
					spender: SESSION_KEY,
					lifetimeCap: null,
				}),
			},
		],
	});
	return { live, ended, listOwnedObjects, getObjects };
}

/** The owner's allowances when reading their objects returns `error`. */
function readFailing(error: ObjectError) {
	const { listOwnedObjects, getObjects } = ownerAllowances();
	getObjects.mockResolvedValue({ objects: [error] });
	const client = mockCoreClient({ listOwnedObjects, getObjects });
	return listPlaySessionAllowances({ client, owner: OWNER, appType: APP_TYPE });
}

/** The owner's allowances, the transaction their caps report as the opening. */
function findClient(
	opening: unknown = OPENING,
	openings?: Array<{ spender: string; name: string; expiresAtMs?: bigint }>,
) {
	const waitForTransaction = vi
		.fn<(options: unknown) => Promise<unknown>>()
		.mockResolvedValue(opening);
	const core = { ...ownerAllowances(), waitForTransaction };
	if (openings != null) {
		core.getObjects.mockResolvedValue({
			objects: openings.map((options, index) => ({
				objectId: [LIVE, PAUSED][index],
				type: ALLOWANCE_TYPE,
				content: allowanceContent({ app: APP_TYPE, lifetimeCap: 1_000n, ...options }),
			})),
		});
	}
	return { client: mockCoreClient(core), waitForTransaction };
}

const find = (client: ClientWithCoreApi) =>
	findPlaySession({
		client,
		owner: OWNER,
		session: SESSION_KEY,
		appType: APP_TYPE,
		termsType: TERMS_TYPE,
	});

describe('play session config', () => {
	it('types SugarPlay and SessionTerms with the configured package', () => {
		expect(
			resolvePlaySessionConfig({
				...TEST_CONFIG,
				packageIds: { ...TEST_CONFIG.packageIds, playSession: PLAY_SESSION },
			}),
		).toEqual({
			packageId: PLAY_SESSION,
			registryId: TEST_CONFIG.objectIds.playSessionRegistry,
			appType: APP_TYPE,
			termsType: TERMS_TYPE,
		});
	});

	it.each([
		{ missing: 'package', ids: { packageIds: { ...TEST_CONFIG.packageIds, playSession: '' } } },
		{
			missing: 'registry',
			ids: { objectIds: { ...TEST_CONFIG.objectIds, playSessionRegistry: '' } },
		},
	])('rejects a config without a $missing id', ({ ids }) => {
		expect(() => resolvePlaySessionConfig({ ...TEST_CONFIG, ...ids })).toThrow(TypeError);
	});
});

describe('listPlaySessionAllowances', () => {
	it('keeps the allowances bound to Sugar play sessions and reports a paused session', async () => {
		const { listOwnedObjects, getObjects } = ownerAllowances();
		const client = mockCoreClient({ listOwnedObjects, getObjects });

		const allowances = await listPlaySessionAllowances({ client, owner: OWNER, appType: APP_TYPE });

		expect(listOwnedObjects).toHaveBeenCalledWith(
			expect.objectContaining({
				owner: OWNER,
				type: `${SUI_FRAMEWORK_ADDRESS}::allowance::AllowanceCap`,
			}),
		);
		expect(allowances).toEqual([
			{
				coinType: SUI_TYPE_ARG,
				capId: address('6'),
				allowanceId: LIVE,
				status: 'active',
				spender: SESSION_KEY,
				stakeLimit: 1_000n,
				spent: 40n,
				expiresAtMs: 1_900_000_000_000,
				name: LIVE_NAME,
				openingDigest: 'opening-0',
			},
			{
				coinType: SUI_TYPE_ARG,
				capId: address('7'),
				allowanceId: PAUSED,
				status: 'paused',
				spender: null,
				stakeLimit: null,
				spent: 40n,
				expiresAtMs: 1_900_000_000_000,
				name: PAUSED_NAME,
				openingDigest: 'opening-1',
			},
		]);
	});
});

describe('playSessionAllowanceStatus', () => {
	const NOW = 1_800_000_000_000;
	const live = { spender: SESSION_KEY, stakeLimit: 100n, spent: 0n, expiresAtMs: NOW + 60_001 };

	// A paused session (spender 0x0, read as null) never reads as active; once expired it cannot resume.
	it.each([
		['expired', { ...live, spender: null, spent: 100n, expiresAtMs: NOW }],
		['limit-reached', { ...live, spender: null, spent: 100n }],
		['paused', { ...live, spender: null, spent: 99n }],
		['expired', { ...live, spent: 100n, expiresAtMs: NOW }],
		['limit-reached', { ...live, spent: 100n }],
		['active', { ...live, stakeLimit: null, spent: 1_000n }],
		// A bet sent in the last minute could land after the expiry.
		['expired', { ...live, expiresAtMs: NOW + 60_000 }],
	] as const)('reads %s', (status, allowance) => {
		expect(playSessionAllowanceStatus({ ...allowance, nowMs: NOW })).toBe(status);
	});
});

describe('listPlaySessionAllowances read errors', () => {
	it('skips a deleted allowance', async () => {
		await expect(
			readFailing(new ObjectError('deleted', 'gone', { reason: 'deleted', objectId: LIVE })),
		).resolves.toEqual([]);
	});

	// Audit L5: a transient read error must not pass for a revoked session.
	it('rejects on any other read error', async () => {
		const unknown = new ObjectError('unavailable', 'timeout', {
			reason: 'unknown',
			objectId: LIVE,
		});
		await expect(readFailing(unknown)).rejects.toBe(unknown);
	});
});

describe('findPlaySession', () => {
	it('finds the live session of a session key from the opening of its caps', async () => {
		const { client: sui, waitForTransaction } = findClient();

		await expect(find(sui)).resolves.toEqual({
			termsId: address('c'),
			allowances: [
				expect.objectContaining({ allowanceId: LIVE, capId: address('6'), status: 'active' }),
			],
			expiresAtMs: 1_900_000_000_000,
			name: LIVE_NAME,
		});
		expect(waitForTransaction).toHaveBeenCalledWith(
			expect.objectContaining({ digest: 'opening-0' }),
		);
	});

	it('finds a paused session from the session address its name starts with', async () => {
		const { client: sui, waitForTransaction } = findClient();

		await expect(
			findPlaySession({
				client: sui,
				owner: OWNER,
				session: PAUSED_KEY,
				appType: APP_TYPE,
				termsType: TERMS_TYPE,
			}),
		).resolves.toEqual({
			termsId: address('c'),
			allowances: [
				expect.objectContaining({ allowanceId: PAUSED, capId: address('7'), status: 'paused' }),
			],
			expiresAtMs: 1_900_000_000_000,
			name: PAUSED_NAME,
		});
		expect(waitForTransaction).toHaveBeenCalledWith(
			expect.objectContaining({ digest: 'opening-1' }),
		);
	});

	it('prefers a live session over an expired opening of the same key', async () => {
		const { client: sui, waitForTransaction } = findClient(OPENING, [
			{ spender: SESSION_KEY, name: LIVE_NAME, expiresAtMs: 1n },
			{ spender: SESSION_KEY, name: LIVE_NAME },
		]);

		await expect(find(sui)).resolves.toMatchObject({
			allowances: [{ allowanceId: PAUSED, status: 'active' }],
		});
		expect(waitForTransaction).toHaveBeenCalledWith(
			expect.objectContaining({ digest: 'opening-1' }),
		);
	});

	it('rejects a failed opening and an opening without terms', async () => {
		const failed = findClient({ $kind: 'FailedTransaction' });
		const empty = findClient({
			$kind: 'Transaction',
			Transaction: { effects: { changedObjects: [] }, objectTypes: {} },
		});

		await expect(find(failed.client)).rejects.toThrow('failed');
		await expect(find(empty.client)).rejects.toThrow('opened no play session');
	});

	it('returns null for a session key without a live or paused allowance', async () => {
		const { client: sui } = findClient();

		await expect(
			findPlaySession({
				client: sui,
				owner: OWNER,
				session: address('9'),
				appType: APP_TYPE,
				termsType: TERMS_TYPE,
			}),
		).resolves.toBeNull();
	});
});
