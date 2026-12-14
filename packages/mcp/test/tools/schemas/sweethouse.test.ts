// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { z } from 'zod/v4';
import { coinflipInputSchema } from '../../../src/tools/schemas/games.js';
import {
	buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInputSchema,
	buildSweetHouseDepositTransactionInputSchema,
	buildSweetHouseRedeemRequestTransactionInputSchema,
} from '../../../src/tools/schemas/sweethouse.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const owner = testAddress('a');
const requestId = testAddress('b');

describe('SweetHouse input schemas', () => {
	it.each([
		// Only standard games have a play session entry.
		{ schema: coinflipInputSchema, wallets: ['connected', 'session', 'play-session'] },
		{ schema: buildSweetHouseDepositTransactionInputSchema, wallets: ['connected', 'session'] },
	])('publishes the shared execution wallet defaults and constraints', ({ schema, wallets }) => {
		const properties = z.toJSONSchema(schema, { io: 'input' }).properties;
		expect(properties).toMatchObject({
			executionWallet: { enum: wallets, default: 'connected' },
			sessionWalletId: { format: 'uuid' },
		});
		expect(schema.parse({ mode: 'read-only' }).executionWallet).toBe('connected');
		expect(schema.safeParse({ mode: 'read-only', sessionWalletId: 'invalid' }).success).toBe(false);
		expect(schema.safeParse({ mode: 'read-only', unknownKey: true }).success).toBe(false);
	});
	it('requires deposit amount unless read-only planning is requested', () => {
		expect(buildSweetHouseDepositTransactionInputSchema.parse({ mode: 'read-only' }).mode).toBe(
			'read-only',
		);
		expect(() => buildSweetHouseDepositTransactionInputSchema.parse({ owner })).toThrow(
			/amount is required/u,
		);
	});

	it('requires delayed claim request id and validates it as a Sui object id', () => {
		expect(
			buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInputSchema.parse({
				owner,
				requestId,
			}),
		).toMatchObject({ requestId });
		expect(() =>
			buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInputSchema.parse({
				owner,
				requestId: '0x123',
			}),
		).toThrow(/valid Sui object id/u);
		expect(() =>
			buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInputSchema.parse({ owner }),
		).toThrow(/requestId is required/u);
	});

	it.each([
		['deposits', buildSweetHouseDepositTransactionInputSchema],
		['redeem requests', buildSweetHouseRedeemRequestTransactionInputSchema],
		['delayed redeem claims', buildSweetHouseClaimOwnRedeemRequestAfterDelayTransactionInputSchema],
	] as const)('rejects partner on SweetHouse %s', (_name, schema) => {
		expect(schema.safeParse({ partner: `0x${'1'.repeat(64)}` }).error?.issues).toContainEqual(
			expect.objectContaining({ code: 'unrecognized_keys', keys: ['partner'] }),
		);
	});
});
