// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizeStructTag, SUI_DECIMALS, SUI_TYPE_ARG } from '@mysten/sui/utils';
import { describe, expect, it } from 'vitest';
import { COINS, OBJECT_IDS, PACKAGE_IDS } from '../../../src/configs/index.js';
import { TypeName } from '../../../src/contracts/core/deps/0x0000000000000000000000000000000000000000000000000000000000000001/type_name.js';
import {
	Parameters as PlinkoParameters,
	PlinkoSettingsKey,
} from '../../../src/contracts/plinko/plinko.js';
import { resolvePriceInfoObjectId, resolveSugarConfig } from '../../../src/helpers/index.js';

describe('resolveSugarConfig', () => {
	it.each(['testnet', 'mainnet'] as const)(
		'returns only supported own coin entries without inherited properties on %s',
		(network) => {
			const { coins } = resolveSugarConfig({ network });

			expect(Object.getPrototypeOf(coins)).toBeNull();
			expect(Object.keys(coins)).toEqual(Object.keys(COINS[network]));
			expect(Object.hasOwn(coins, 'sui')).toBe(true);
			expect(Object.hasOwn(coins, 'usdc')).toBe(true);
			expect(Reflect.get(coins, 'constructor')).toBeUndefined();
			expect(Reflect.get(coins, '__proto__')).toBeUndefined();
			expect(JSON.parse(JSON.stringify(coins))).toEqual({ sui: coins.sui, usdc: coins.usdc });
		},
	);

	it('resolves NFT package ids and default coin types', () => {
		const config = resolveSugarConfig({ network: 'testnet' });

		expect(config.coins.sui).toEqual({
			coinType: normalizeStructTag(COINS.testnet.sui.coinType),
			decimals: 9,
			priceInfoObjectId: COINS.testnet.sui.priceInfoObjectId,
		});
		expect(config.coins.usdc).toEqual({
			coinType: normalizeStructTag(COINS.testnet.usdc.coinType),
			decimals: 6,
			priceInfoObjectId: COINS.testnet.usdc.priceInfoObjectId,
		});
		expect(config.packageIds).toEqual(PACKAGE_IDS.testnet);
		expect(config.objectIds).toEqual(OBJECT_IDS.testnet);
	});

	it.each([{ decimals: 0 }, { priceInfoObjectId: COINS.testnet.usdc.priceInfoObjectId }])(
		'rejects conflicting metadata for an alias: %j',
		(override) => {
			const sui = COINS.testnet.sui;
			expect(() =>
				resolveSugarConfig({
					network: 'testnet',
					config: { coins: { usdc: { ...sui, ...override } } },
				}),
			).toThrow('Conflicting metadata');
		},
	);
	it('accepts aliases with identical metadata', () => {
		const { coins } = resolveSugarConfig({
			network: 'testnet',
			config: { coins: { usdc: COINS.testnet.sui } },
		});
		expect(coins.usdc).toEqual(coins.sui);
	});
	it('uses the selected network package map', () => {
		const config = resolveSugarConfig({ network: 'mainnet' });

		expect(config.objectIds.sweetHouse).toBe(OBJECT_IDS.mainnet.sweetHouse);
		expect(config.objectIds.nftV1Factory).toBe(OBJECT_IDS.mainnet.nftV1Factory);
		expect(config.packageIds).toEqual({ nftV1: PACKAGE_IDS.mainnet.nftV1, playSession: '' });
		expect(config.coins.sui).toEqual({
			coinType: SUI_TYPE_ARG,
			decimals: SUI_DECIMALS,
			priceInfoObjectId: COINS.mainnet.sui.priceInfoObjectId,
		});
	});

	it('accepts an empty id only where the network default is empty', () => {
		const { packageIds, objectIds } = resolveSugarConfig({ network: 'mainnet' });
		const config = { packageIds, objectIds };

		expect(packageIds.playSession).toBe('');
		expect(objectIds.playSessionRegistry).toBe('');
		expect(resolveSugarConfig({ network: 'mainnet', config })).toMatchObject(config);
		expect(() => resolveSugarConfig({ network: 'testnet', config })).toThrow(
			'Invalid package id configuration for playSession',
		);
	});

	it('resolves price info object ids through supported coins', () => {
		const config = resolveSugarConfig({ network: 'testnet' });
		config.coins.sui.priceInfoObjectId = '0xabc';

		expect(
			resolvePriceInfoObjectId({
				config,
				coinType: COINS.testnet.sui.coinType,
			}),
		).toBe('0xabc');
	});

	it('rejects a missing price info object id with TypeError', () => {
		const config = resolveSugarConfig({ network: 'testnet' });
		config.coins.sui.priceInfoObjectId = '';

		expect(() =>
			resolvePriceInfoObjectId({ config, coinType: COINS.testnet.sui.coinType }),
		).toThrow(
			new TypeError(
				`Missing price info object configuration for coin type ${COINS.testnet.sui.coinType}`,
			),
		);
	});

	it.each([
		{ coinType: 'not-a-coin-type' },
		{ decimals: Number.NaN },
		{ decimals: 1.5 },
		{ decimals: -1 },
		{ decimals: 256 },
		{ priceInfoObjectId: 'not-an-object-id' },
	])('rejects invalid coin metadata with TypeError: %j', (metadata) => {
		expect(() =>
			resolveSugarConfig({
				network: 'testnet',
				config: { coins: { sui: metadata } },
			}),
		).toThrow(new TypeError('Invalid coin metadata configuration for supported coin sui'));
	});

	it.each([0, 255])('accepts coin decimals at the u8 boundary (%i)', (decimals) => {
		const { coins } = resolveSugarConfig({
			network: 'testnet',
			config: { coins: { usdc: { decimals } } },
		});

		expect(coins.usdc.decimals).toBe(decimals);
	});

	it('maps configured coins to supported coin object ids', () => {
		const config = resolveSugarConfig({ network: 'testnet' });
		config.coins.sui.priceInfoObjectId = '0xsui';
		config.coins.usdc.priceInfoObjectId = '0xusdc';

		expect(
			resolvePriceInfoObjectId({
				config,
				coinType: COINS.testnet.sui.coinType,
			}),
		).toBe('0xsui');
		expect(
			resolvePriceInfoObjectId({
				config,
				coinType: COINS.testnet.usdc.coinType,
			}),
		).toBe('0xusdc');
	});

	it('applies network config overrides for supported coins', () => {
		const config = resolveSugarConfig({
			network: 'testnet',
			config: {
				packageIds: {
					nftV1: `0x${'a'.repeat(64)}`,
					range: `0x${'b'.repeat(64)}`,
				},
				objectIds: {
					sweetHouse: `0x${'c'.repeat(64)}`,
				},
				coins: {
					sui: {
						coinType: SUI_TYPE_ARG,
						decimals: SUI_DECIMALS,
						priceInfoObjectId: `0x${'d'.repeat(64)}`,
					},
					usdc: {
						coinType: '0x999::usdc::USDC',
						decimals: 4,
						priceInfoObjectId: `0x${'e'.repeat(64)}`,
					},
				},
			},
		});

		expect(config.packageIds.nftV1).toBe(`0x${'a'.repeat(64)}`);
		expect(config.packageIds.range).toBe(`0x${'b'.repeat(64)}`);
		expect(config.objectIds.sweetHouse).toBe(`0x${'c'.repeat(64)}`);
		expect(config.coins.sui).toEqual({
			coinType: SUI_TYPE_ARG,
			decimals: SUI_DECIMALS,
			priceInfoObjectId: `0x${'d'.repeat(64)}`,
		});
		expect(config.coins.usdc).toEqual({
			coinType: normalizeStructTag('0x999::usdc::USDC'),
			decimals: 4,
			priceInfoObjectId: `0x${'e'.repeat(64)}`,
		});
		expect(
			resolvePriceInfoObjectId({
				config,
				coinType: '0x999::usdc::USDC',
			}),
		).toBe(`0x${'e'.repeat(64)}`);
	});

	it.each([
		['packageIds', { packageIds: { nftV1: 'not-an-object-id' } }],
		['objectIds', { objectIds: { sweetHouse: 'not-an-object-id' } }],
	])('rejects invalid %s overrides', (_kind, config) => {
		expect(() => resolveSugarConfig({ network: 'testnet', config })).toThrow(TypeError);
		expect(() => resolveSugarConfig({ network: 'testnet', config })).toThrow(
			/Invalid (package|object) id configuration/u,
		);
	});

	it('builds the SweetHouse settings key type with the generated typeTag helper', () => {
		expect(PlinkoSettingsKey.typeTag()).toBe('@suigar/plinko::plinko::PlinkoSettingsKey');
	});

	it('supports generated type tags with positional type arguments', () => {
		expect(
			PlinkoParameters.typeTag({
				package: '0x456',
				typeArguments: [SUI_TYPE_ARG],
			}),
		).toBe(`0x456::plinko::Parameters<${SUI_TYPE_ARG}>`);
	});

	it('builds generated TypeName tags independently from TypeName key values', () => {
		expect(TypeName.typeTag()).toBe(normalizeStructTag(TypeName.name));
	});

	it('throws when no price info object id is configured for the requested coin type', () => {
		const config = resolveSugarConfig({ network: 'testnet' });

		expect(() =>
			resolvePriceInfoObjectId({
				config,
				coinType: '0x999::custom::COIN',
			}),
		).toThrow('Unsupported coin type');
	});
});
