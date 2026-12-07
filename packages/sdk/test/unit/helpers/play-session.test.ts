// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { ClientWithCoreApi } from '@mysten/sui/client';
import { normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import { describe, expect, it, vi } from 'vitest';
import { AllowanceCapStruct, AllowanceStruct } from '../../../src/bcs/allowance.js';
import {
	listPlaySessionAllowances,
	readOpenedPlaySession,
	resolvePlaySessionConfig,
} from '../../../src/helpers/play-session.js';
import { TEST_CONFIG } from '../../utils.js';

const address = (fill: string) => normalizeSuiAddress(`0x${fill.repeat(64)}`);
const OWNER = address('a');
const SESSION_KEY = address('b');
const PLAY_SESSION = address('1');
const SUI = normalizeStructTag('0x2::sui::SUI');
const APP_TYPE = normalizeStructTag(`${PLAY_SESSION}::play_session::SugarPlay`);
const TERMS_TYPE = normalizeStructTag(`${PLAY_SESSION}::play_session::SessionTerms`);
const ALLOWANCE_TYPE = `0x2::allowance::Allowance<0x2::balance::Balance<${SUI}>>`;

function allowanceContent({
	app,
	spender,
	lifetimeCap,
}: {
	app: string;
	spender: string;
	lifetimeCap: bigint | null;
}) {
	return AllowanceStruct.serialize({
		id: address('0'),
		settings: {
			funder: OWNER,
			spender,
			app: { name: app.slice(2) },
			lifetime_cap: lifetimeCap,
			start_timestamp_ms: null,
			expiration_timestamp_ms: 1_900_000_000_000n,
			rate_limit: null,
			name: 'Sugar play session',
		},
		current_spend: 40n,
	}).toBytes();
}

describe('play session config', () => {
	it('needs the package and the registry, and types SugarPlay with the original package', () => {
		expect(() => resolvePlaySessionConfig(TEST_CONFIG)).toThrow(TypeError);
		const resolved = resolvePlaySessionConfig({
			...TEST_CONFIG,
			packageIds: {
				...TEST_CONFIG.packageIds,
				playSession: address('5'),
				playSessionOriginal: PLAY_SESSION,
			},
			objectIds: { ...TEST_CONFIG.objectIds, playSessionRegistry: address('3') },
		});
		expect(resolved.packageId).toBe(address('5'));
		expect(resolved.appType).toBe(APP_TYPE);
		expect(resolved.termsType).toBe(TERMS_TYPE);
	});
});

describe('listPlaySessionAllowances', () => {
	it('keeps the allowances bound to Sugar play sessions and reports an ended session', async () => {
		const live = address('d');
		const ended = address('e');
		const foreign = address('f');
		const capOf = (allowance: string) =>
			AllowanceCapStruct.serialize({ id: address('0'), allowance }).toBytes();
		const listOwnedObjects = vi.fn<(options: unknown) => Promise<unknown>>().mockResolvedValue({
			objects: [live, ended, foreign].map((allowance, index) => ({
				objectId: address(String(index + 6)),
				content: capOf(allowance),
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
						lifetimeCap: (1n << 256n) - 1n,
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
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A client with only the core methods under test.
		const client = { core: { listOwnedObjects, getObjects } } as unknown as ClientWithCoreApi;

		const allowances = await listPlaySessionAllowances(client, { owner: OWNER, appType: APP_TYPE });

		expect(listOwnedObjects).toHaveBeenCalledWith(
			expect.objectContaining({ owner: OWNER, type: '0x2::allowance::AllowanceCap' }),
		);
		expect(allowances).toEqual([
			{
				coinType: SUI,
				capId: address('6'),
				allowanceId: live,
				spender: SESSION_KEY,
				stakeLimit: 1_000n,
				spent: 40n,
				expiresAtMs: 1_900_000_000_000,
			},
			{
				coinType: SUI,
				capId: address('7'),
				allowanceId: ended,
				spender: null,
				stakeLimit: null,
				spent: 40n,
				expiresAtMs: 1_900_000_000_000,
			},
		]);
	});
});

const created = (objectId: string) => ({ objectId, idOperation: 'Created' });

const read = (client: unknown) =>
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A client with only the core methods under test.
	readOpenedPlaySession(client as ClientWithCoreApi, { digest: 'd', termsType: TERMS_TYPE });

describe('readOpenedPlaySession', () => {
	it('reads the created terms and each allowance with its cap', async () => {
		const waitForTransaction = vi.fn<(options: unknown) => Promise<unknown>>().mockResolvedValue({
			$kind: 'Transaction',
			Transaction: {
				effects: {
					changedObjects: [
						created(address('c')),
						created(address('d')),
						created(address('e')),
						{ objectId: address('9'), idOperation: 'None' },
					],
				},
				objectTypes: {
					[address('c')]: TERMS_TYPE,
					[address('d')]: ALLOWANCE_TYPE,
					[address('e')]: `0x2::allowance::AllowanceCap<0x2::balance::Balance<${SUI}>>`,
					[address('9')]: '0x2::coin::Coin<0x2::sui::SUI>',
				},
			},
		});
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A client with only the core methods under test.
		const client = { core: { waitForTransaction } } as unknown as ClientWithCoreApi;

		await expect(
			readOpenedPlaySession(client, { digest: 'digest', termsType: TERMS_TYPE }),
		).resolves.toEqual({
			termsId: address('c'),
			allowances: [{ coinType: SUI, allowanceId: address('d'), capId: address('e') }],
		});
	});

	it('rejects a failed opening and a transaction without terms', async () => {
		const failed = {
			core: {
				waitForTransaction: vi
					.fn<(options: unknown) => Promise<unknown>>()
					.mockResolvedValue({ $kind: 'FailedTransaction' }),
			},
		};
		const empty = {
			core: {
				waitForTransaction: vi.fn<(options: unknown) => Promise<unknown>>().mockResolvedValue({
					$kind: 'Transaction',
					Transaction: { effects: { changedObjects: [] }, objectTypes: {} },
				}),
			},
		};

		await expect(read(failed)).rejects.toThrow('failed');
		await expect(read(empty)).rejects.toThrow('opened no play session');
	});
});
