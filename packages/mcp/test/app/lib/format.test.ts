// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import {
	amountText,
	balanceText,
	dynamicEntries,
	formatValue,
	labelFor,
	stringify,
	valueTone,
	visibleDefinitionEntries,
} from '../../../src/app/src/lib/format.js';

describe('stringify', () => {
	it('serializes bigint values as strings', () => {
		expect(stringify({ amount: 1n })).toContain('"amount": "1"');
	});
});

describe('formatValue', () => {
	it('formats labeled identifiers', () => {
		expect(formatValue({ label: 'Coinflip', id: 'coinflip' })).toBe('Coinflip (coinflip)');
	});

	it('formats identifiers and arrays', () => {
		expect(formatValue({ id: 'coinflip' })).toBe('coinflip');
		expect(formatValue(['one', 'two'])).toBe('one, two');
		expect(formatValue([])).toBeNull();
	});

	it('serializes other objects and preserves primitive values', () => {
		expect(formatValue({ network: 'testnet' })).toContain('"network": "testnet"');
		expect(formatValue('value')).toBe('value');
	});
});

describe('labelFor', () => {
	it('converts camel-case and snake-case keys to title labels', () => {
		expect(labelFor('gasBudgetMist')).toBe('Gas Budget Mist');
		expect(labelFor('coin_type')).toBe('Coin Type');
	});
});

describe('dynamicEntries', () => {
	it('uses display companions and omits hidden SDK fields', () => {
		expect(
			dynamicEntries({
				stake: '1000000',
				stake_display: '1 USDC',
				coin_type: '0x2::sui::SUI',
				metadata: {},
			}),
		).toEqual([['Stake', '1 USDC']]);
	});

	it('uses the raw value when no display companion exists', () => {
		expect(dynamicEntries({ network: 'testnet' })).toEqual([['Network', 'testnet']]);
	});
});

describe('amountText', () => {
	it('formats display and raw base-unit amounts', () => {
		expect(amountText({ display: '1 USDC', raw: '1000000' })).toBe('1 USDC (1000000 base units)');
	});

	it('returns values without amount metadata unchanged', () => {
		const value = '1000000';

		expect(amountText(value)).toBe(value);
	});
});

describe('balanceText', () => {
	it('prefers the display balance and appends the symbol', () => {
		expect(balanceText({ balance: '1000', balanceDisplay: '0.000001', symbol: 'SUI' })).toBe(
			'0.000001 SUI',
		);
	});

	it('falls back to the raw balance without a symbol', () => {
		expect(balanceText({ balance: '1000' })).toBe('1000 ');
	});
});

describe('visibleDefinitionEntries', () => {
	it('keeps entries with displayable values', () => {
		expect(
			visibleDefinitionEntries([
				['Present', 'value'],
				['Empty', ''],
				['Missing', null],
			]),
		).toEqual([['Present', 'value']]);
	});
});

describe('valueTone', () => {
	it('marks successful values as success', () => {
		expect(valueTone({ label: 'Status', value: 'success' })).toBe('success');
	});

	it('marks failed and error values as error', () => {
		expect(valueTone({ label: 'Execution Error', value: 'pending' })).toBe('error');
		expect(valueTone({ label: 'Status', value: 'failed' })).toBe('error');
		expect(valueTone({ label: 'Status', value: false })).toBe('error');
	});

	it('returns null for neutral values', () => {
		expect(valueTone({ label: 'Status', value: 'pending' })).toBeNull();
	});
});
