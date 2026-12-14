// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import {
	connectionInputSchema,
	getExecutionStatusInputSchema,
	getSessionWalletInputSchema,
	getWalletBalancesInputSchema,
	listWalletCoinsInputSchema,
	MAX_CONNECTION_TIMEOUT_MS,
	sessionWalletInputSchema,
} from '../../../src/tools/schemas/wallet.js';

describe('wallet input schemas', () => {
	it('defaults to 50 coins and accepts up to 100 per page', () => {
		expect(listWalletCoinsInputSchema.parse({}).limit).toBe(50);
		expect(listWalletCoinsInputSchema.parse({ limit: 100 }).limit).toBe(100);
		expect(listWalletCoinsInputSchema.safeParse({ limit: 101 }).success).toBe(false);
	});

	it.each([
		['all bridge options', { network: 'mainnet', timeoutMs: 1000, maxBodyBytes: 2048, open: true }],
		['explicit open', { open: true }],
		['the longest bridge timeout', { timeoutMs: MAX_CONNECTION_TIMEOUT_MS }],
	])('accepts %s for connection tools', (_name, input) => {
		expect(connectionInputSchema.parse(input)).toEqual(input);
	});

	it.each([
		['caller-selected web origin', { webUrl: 'https://example.com' }, /Unrecognized key/u],
		['non-positive timeout', { timeoutMs: 0 }, /Too small/u],
		['timeout above 30 minutes', { timeoutMs: MAX_CONNECTION_TIMEOUT_MS + 1 }, /Too big/u],
		[
			'open false, which would hide the bridge URL',
			{ open: false },
			/open: false is not supported/u,
		],
		['non-integer body size', { maxBodyBytes: 1.5 }, /expected int/u],
		['removed noOpen option', { noOpen: true }, /Unrecognized key/u],
		[
			'removed provider and SDK options',
			{ providerUrl: 'https://example.test' },
			/Unrecognized key/u,
		],
		['removed partner option', { partner: `0x${'1'.repeat(64)}` }, /Unrecognized key/u],
	])('rejects %s for connection tools', (_name, input, error) => {
		expect(() => connectionInputSchema.parse(input)).toThrow(error);
	});

	it.each([
		['session wallet setup', sessionWalletInputSchema, 'config'],
		['execution status', getExecutionStatusInputSchema, 'partner'],
		['the execution status network', getExecutionStatusInputSchema, 'network'],
		['wallet balance reads', getWalletBalancesInputSchema, 'partner'],
		['session wallet reads', getSessionWalletInputSchema, 'partner'],
	] as const)('rejects removed options for %s', (_name, schema, key) => {
		expect(schema.safeParse({ [key]: {} }).error?.issues).toContainEqual(
			expect.objectContaining({ code: 'unrecognized_keys', keys: [key] }),
		);
	});
});
