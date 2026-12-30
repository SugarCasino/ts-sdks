// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs } from '@mysten/sui/bcs';
import type { ClientWithCoreApi } from '@mysten/sui/client';
import type { Transaction } from '@mysten/sui/transactions';
import { normalizeStructTag, SUI_TYPE_ARG } from '@mysten/sui/utils';
import { vi } from 'vitest';

type ContractCallOptions = {
	package?: string;
	typeArguments?: Array<string>;
	arguments: Array<unknown>;
};

type ContractCallMock = (options: ContractCallOptions) => (tx: Transaction) => unknown;

const textEncoder = new TextEncoder();
const testAddress = (fill: string) => `0x${fill.repeat(64)}`;

export const TEST_CONFIG = {
	packageIds: {
		nftV1: testAddress('a'),
		core: testAddress('b'),
		referral: testAddress('c'),
		coinflip: testAddress('d'),
		keno: testAddress('e'),
		limbo: testAddress('f'),
		plinko: `0x${'ab'.repeat(32)}`,
		pvpCoinflip: `0x${'bc'.repeat(32)}`,
		range: `0x${'cd'.repeat(32)}`,
		soccer: `0x${'de'.repeat(32)}`,
		wheel: `0x${'ef'.repeat(32)}`,
		playSession: `0x${'fa'.repeat(32)}`,
	},
	objectIds: {
		sweetHouse: '0x456',
		nftV1Factory: '0xnft-v1-factory',
		playSessionRegistry: '0xplay-session-registry',
	},
	registryIds: {
		pvpCoinflip: '0xregistry',
	},
	coins: {
		sui: {
			coinType: SUI_TYPE_ARG,
			decimals: 9,
			priceInfoObjectId: '0x789',
		},
		usdc: {
			coinType: normalizeStructTag('0xusdc::coin::USDC'),
			decimals: 6,
			priceInfoObjectId: '0x987',
		},
	},
} as const;

/** A client with only the core methods under test. */
export function mockCoreClient(core: object): ClientWithCoreApi {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The code under test reads only the given methods.
	return { core } as unknown as ClientWithCoreApi;
}

export function writeU64(value: bigint): Array<number> {
	const bytes = Array.from({ length: 8 }, () => 0);
	for (let index = 0; index < 8; index += 1) {
		bytes[index] = Number((value >> BigInt(8 * index)) & 0xffn);
	}
	return bytes;
}

export function encodeFloat(value: number): Array<number> {
	if (value === 0) {
		return [0, ...writeU64(0n), ...writeU64(0n)];
	}

	const isNegative = value < 0;
	const magnitude = Math.abs(value);
	const exponent = Math.floor(Math.log2(magnitude));
	const mantissa = BigInt(Math.round(magnitude * Math.pow(2, 52 - exponent)));

	return [isNegative ? 1 : 0, ...writeU64(BigInt(exponent)), ...writeU64(mantissa)];
}

export function encodeString(value: string): Array<number> {
	return Array.from(bcs.string().serialize(value).toBytes());
}

export function encodeUtf8(value: string): Array<number> {
	return Array.from(textEncoder.encode(value));
}

export function createContractCallMock() {
	return vi.fn<ContractCallMock>(() => (tx: Transaction) => tx.object('0x777'));
}

export function getFirstMockArg(mock: {
	mock: { calls: Array<[ContractCallOptions]> };
}): ContractCallOptions {
	const options = mock.mock.calls[0]?.[0];
	if (!options) {
		throw new Error('Expected a contract call.');
	}
	return options;
}
