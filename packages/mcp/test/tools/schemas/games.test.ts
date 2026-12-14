// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import {
	coinflipInputSchema,
	kenoInputSchema,
	pvpCoinflipCancelInputSchema,
	pvpCoinflipCreateInputSchema,
	pvpCoinflipJoinInputSchema,
	soccerInputSchema,
} from '../../../src/tools/schemas/games.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const owner = testAddress('a');
const gameId = testAddress('b');

describe('game input schemas', () => {
	it('accepts decimal currency strings and rejects negative stake values', () => {
		const input = coinflipInputSchema.parse({
			mode: 'build',
			owner,
			stake: '1.25',
			side: 'heads',
		});

		expect(input.stake).toBe('1.25');
		expect(input.network).toBeUndefined();
		expect(() => coinflipInputSchema.parse({ stake: -1 })).toThrow(/Too small/u);
	});

	it('defaults to connected execution and accepts direct session execution', () => {
		expect(coinflipInputSchema.parse({ owner, stake: 1, side: 'heads' }).executionWallet).toBe(
			'connected',
		);
		expect(
			coinflipInputSchema.parse({
				mode: 'execute',
				executionWallet: 'session',
				network: 'testnet',
				stake: 1,
				side: 'heads',
			}),
		).toMatchObject({ mode: 'execute', executionWallet: 'session', network: 'testnet' });
	});

	it('requires an explicit network for session-wallet execution only', () => {
		expect(() =>
			coinflipInputSchema.parse({
				mode: 'execute',
				executionWallet: 'session',
				stake: 1,
				side: 'heads',
			}),
		).toThrow(/network is required/u);
		expect(
			coinflipInputSchema.parse({ mode: 'execute', owner, stake: 1, side: 'heads' }).network,
		).toBeUndefined();
	});

	it('lets a standard game bet for the paired wallet with the play session key', () => {
		const bet = { executionWallet: 'play-session', stake: 1, side: 'heads' };
		// No owner in any mode: the play session key only ever bets for the paired wallet.
		expect(coinflipInputSchema.parse(bet)).toMatchObject({ mode: 'build' });
		expect(
			coinflipInputSchema.parse({ ...bet, mode: 'execute', network: 'testnet' }),
		).toMatchObject({ executionWallet: 'play-session' });
		expect(() => coinflipInputSchema.parse({ ...bet, mode: 'execute' })).toThrow(
			/network is required.*play-session/u,
		);
		// No one approves it, and a low budget would let losses land while wins run out of gas.
		expect(() => coinflipInputSchema.parse({ ...bet, gasBudget: 10_000_000 })).toThrow(
			/gasBudget cannot be set/u,
		);
		// PvP Coinflip has no play session entry.
		expect(() =>
			pvpCoinflipCreateInputSchema.parse({
				owner,
				stake: 1,
				creatorSide: 'heads',
				executionWallet: 'play-session',
			}),
		).toThrow(/Invalid option/u);
	});

	it('keeps PvP join game id optional for read-only planning', () => {
		expect(pvpCoinflipJoinInputSchema.parse({ mode: 'read-only' }).mode).toBe('read-only');
		expect(() => pvpCoinflipJoinInputSchema.parse({ owner })).toThrow(/gameId is required/u);
		expect(pvpCoinflipJoinInputSchema.parse({ owner, gameId })).toMatchObject({ gameId });
	});

	it('bounds Soccer ids to their Move integer widths', () => {
		expect(
			soccerInputSchema.parse({
				owner,
				stake: 1,
				configId: 255,
				countryId: 65_535,
				shotZoneId: 255,
			}),
		).toMatchObject({ countryId: 65_535 });
		expect(() => soccerInputSchema.parse({ countryId: 65_536 })).toThrow(/Too big/u);
	});

	it('bounds Keno config and picks to u8 values', () => {
		expect(
			kenoInputSchema.parse({ owner, stake: 1, configId: 255, picks: [0, 255] }),
		).toMatchObject({
			configId: 255,
			picks: [0, 255],
		});
		expect(() => kenoInputSchema.parse({ picks: [256] })).toThrow(/Too big/u);
	});

	it('rejects partner on PvP Coinflip cancellations', () => {
		const schema = pvpCoinflipCancelInputSchema;
		expect(schema.safeParse({ partner: `0x${'1'.repeat(64)}` }).error?.issues).toContainEqual(
			expect.objectContaining({ code: 'unrecognized_keys', keys: ['partner'] }),
		);
	});

	it.each([
		['standard games', coinflipInputSchema],
		['PvP Coinflip create', pvpCoinflipCreateInputSchema],
		['PvP Coinflip join', pvpCoinflipJoinInputSchema],
	] as const)('keeps partner on %s', (_name, schema) => {
		expect(schema.safeParse({ mode: 'read-only', partner: `0x${'1'.repeat(64)}` }).success).toBe(
			true,
		);
	});
});
