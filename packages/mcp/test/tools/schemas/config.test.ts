// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { configInputSchema, readInputSchema } from '../../../src/tools/schemas/config.js';

describe('config input schema', () => {
	it('leaves an omitted network for the saved default and rejects unknown fields', () => {
		expect(configInputSchema.parse({})).toEqual({});
		expect(() => configInputSchema.parse({ network: 'testnet', extra: true })).toThrow(
			/Unrecognized key/u,
		);
	});

	it('rejects partner on read tools', () => {
		expect(readInputSchema.safeParse({ partner: `0x${'1'.repeat(64)}` }).success).toBe(false);
		expect(
			readInputSchema.parse({ network: 'mainnet', providerUrl: 'https://example.test' }),
		).toEqual({ network: 'mainnet', providerUrl: 'https://example.test' });
	});

	it('rejects own __proto__ keys on strict input objects', () => {
		const input: unknown = JSON.parse('{"__proto__":true}');

		expect(() => configInputSchema.parse(input)).toThrow(/Unrecognized key/u);
	});

	it('accepts only supported networks and valid provider URLs', () => {
		expect(configInputSchema.parse({ network: 'mainnet' }).network).toBe('mainnet');
		expect(() => configInputSchema.parse({ network: 'devnet' })).toThrow(/Invalid option/u);
		expect(() => configInputSchema.parse({ providerUrl: 'not-a-url' })).toThrow(/Invalid URL/u);
		expect(() => configInputSchema.parse({ providerUrl: 'http://127.0.0.1:9000' })).toThrow(
			/Invalid URL/u,
		);
		expect(configInputSchema.parse({ providerUrl: 'https://example.test' }).providerUrl).toBe(
			'https://example.test',
		);
	});

	it('uses the SDK package and object override groups', () => {
		expect(
			configInputSchema.parse({
				config: {
					packageIds: { nftV1: '0xnft', referral: '0xreferral', soccer: '0xsoccer' },
					objectIds: { sweetHouse: '0xsweet-house' },
				},
			}),
		).toMatchObject({
			config: {
				packageIds: { nftV1: '0xnft', referral: '0xreferral', soccer: '0xsoccer' },
				objectIds: { sweetHouse: '0xsweet-house' },
			},
		});
	});

	it('enforces the Sui u8 range for coin decimals', () => {
		const coins = { sui: { decimals: 0 }, usdc: { decimals: 255 } };
		expect(configInputSchema.parse({ config: { coins } }).config?.coins).toEqual(coins);

		for (const decimals of [-1, 1.5, 256]) {
			const result = configInputSchema.safeParse({ config: { coins: { sui: { decimals } } } });
			expect(result.error?.issues[0]?.path).toEqual(['config', 'coins', 'sui', 'decimals']);
		}
	});

	it('accepts optional MVR package overrides', () => {
		expect(
			configInputSchema.parse({
				config: { packageIds: { referral: '0xreferral' } },
			}),
		).toMatchObject({ config: { packageIds: { referral: '0xreferral' } } });
	});
});
