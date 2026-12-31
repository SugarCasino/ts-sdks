// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { fromMoveI64, toBigInt, toU16, toU32, toU8 } from '../../../src/utils/index.js';

describe('fromMoveI64', () => {
	it('reads the bits as a signed integer', () => {
		expect(fromMoveI64({ bits: '5' })).toBe(5);
		expect(fromMoveI64({ bits: '18446744073709551615' })).toBe(-1);
	});

	it.each(['oops', '', '-1'])('rejects %j bits', (bits) => {
		expect(() => fromMoveI64({ bits })).toThrow(TypeError);
	});
});

describe('toBigInt', () => {
	it('accepts bigint, number, integer string, and boolean inputs', () => {
		expect(toBigInt(5n)).toBe(5n);
		expect(toBigInt(5)).toBe(5n);
		expect(toBigInt(5.9)).toBe(5n);
		expect(toBigInt(-0.9)).toBe(0n);
		expect(toBigInt('5')).toBe(5n);
		expect(toBigInt('0005')).toBe(5n);
		expect(toBigInt(' 0x10 ')).toBe(16n);
		expect(toBigInt('  ')).toBe(0n);
		expect(toBigInt(true)).toBe(1n);
		expect(toBigInt(false)).toBe(0n);
	});

	it('rejects unsupported input types', () => {
		expect(() => toBigInt(null)).toThrow(
			'Value must be a bigint, number, integer string, or boolean',
		);
	});

	it('rejects invalid string inputs', () => {
		expect(() => toBigInt('5.1')).toThrow(
			'Value must be a bigint, number, integer string, or boolean',
		);
		expect(() => toBigInt('1e3')).toThrow(
			'Value must be a bigint, number, integer string, or boolean',
		);
	});

	it('rejects non-finite numbers', () => {
		expect(() => toBigInt(Number.NaN)).toThrow(
			'Value must be a bigint, number, integer string, or boolean',
		);
		expect(() => toBigInt(Number.POSITIVE_INFINITY)).toThrow(
			'Value must be a bigint, number, integer string, or boolean',
		);
	});

	it('rejects negative values', () => {
		expect(() => toBigInt(-1)).toThrow('Value must be non-negative');
		expect(() => toBigInt(-1n)).toThrow('Value must be non-negative');
		expect(() => toBigInt('-1')).toThrow('Value must be non-negative');
	});
});

describe('toU8', () => {
	it('accepts valid u8 numbers and integer strings', () => {
		expect(toU8(0)).toBe(0);
		expect(toU8(255)).toBe(255);
		expect(toU8('1')).toBe(1);
		expect(toU8('001')).toBe(1);
	});

	it.each([
		[undefined, 'Value must be a finite number or integer string'],
		[true, 'Value must be a u8 integer'],
	])('rejects the unsupported input %s', (value, message) => {
		expect(() => toU8(value)).toThrow(message);
	});

	it('rejects non-finite numbers and invalid strings', () => {
		expect(() => toU8(Number.NaN)).toThrow('Value must be a finite number or integer string');
		expect(() => toU8(Number.NEGATIVE_INFINITY)).toThrow(
			'Value must be a finite number or integer string',
		);
		expect(() => toU8('1.5')).toThrow('Value must be a u8 integer');
	});

	it('rejects non-integer and out-of-range numbers', () => {
		expect(() => toU8(1.5)).toThrow('Value must be a u8 integer');
		expect(() => toU8(-1)).toThrow('Value must be a u8 integer');
		expect(() => toU8(256)).toThrow('Value must be a u8 integer');
		expect(() => toU8('256')).toThrow('Value must be a u8 integer');
		expect(() => toU8('1e3')).toThrow('Value must be a u8 integer');
	});
});

describe('toU16', () => {
	it('accepts valid u16 numbers and integer strings', () => {
		expect(toU16(0)).toBe(0);
		expect(toU16(65_535)).toBe(65_535);
		expect(toU16('1')).toBe(1);
		expect(toU16('0001')).toBe(1);
		expect(toU16('1e3')).toBe(1000);
	});

	it.each([
		[undefined, 'Value must be a finite number or integer string'],
		[true, 'Value must be a u16 integer'],
	])('rejects the unsupported input %s', (value, message) => {
		expect(() => toU16(value)).toThrow(message);
	});

	it('rejects non-finite numbers and invalid strings', () => {
		expect(() => toU16(Number.NaN)).toThrow('Value must be a finite number or integer string');
		expect(() => toU16(Number.NEGATIVE_INFINITY)).toThrow(
			'Value must be a finite number or integer string',
		);
		expect(() => toU16('1.5')).toThrow('Value must be a u16 integer');
	});

	it('rejects non-integer and out-of-range numbers', () => {
		expect(() => toU16(1.5)).toThrow('Value must be a u16 integer');
		expect(() => toU16(-1)).toThrow('Value must be a u16 integer');
		expect(() => toU16(65_536)).toThrow('Value must be a u16 integer');
		expect(() => toU16('65536')).toThrow('Value must be a u16 integer');
	});
});

describe('toU32', () => {
	it('accepts valid u32 numbers and integer strings', () => {
		expect(toU32(0)).toBe(0);
		expect(toU32(4_294_967_295)).toBe(4_294_967_295);
		expect(toU32('1')).toBe(1);
		expect(toU32('0001')).toBe(1);
		expect(toU32('1e3')).toBe(1000);
	});

	it.each([
		[undefined, 'Value must be a finite number or integer string'],
		[true, 'Value must be a u32 integer'],
	])('rejects the unsupported input %s', (value, message) => {
		expect(() => toU32(value)).toThrow(message);
	});

	it('rejects non-finite numbers and invalid strings', () => {
		expect(() => toU32(Number.NaN)).toThrow('Value must be a finite number or integer string');
		expect(() => toU32(Number.NEGATIVE_INFINITY)).toThrow(
			'Value must be a finite number or integer string',
		);
		expect(() => toU32('1.5')).toThrow('Value must be a u32 integer');
	});

	it('rejects non-integer and out-of-range numbers', () => {
		expect(() => toU32(1.5)).toThrow('Value must be a u32 integer');
		expect(() => toU32(-1)).toThrow('Value must be a u32 integer');
		expect(() => toU32(4_294_967_296)).toThrow('Value must be a u32 integer');
		expect(() => toU32('4294967296')).toThrow('Value must be a u32 integer');
	});
});

describe('unsigned integer coercion', () => {
	it.each([toU8, toU16, toU32])('coerces numeric strings and bigints with %s', (convert) => {
		expect(convert(' 2 ')).toBe(2);
		expect(convert('0x10')).toBe(16);
		expect(convert('1e2')).toBe(100);
		expect(convert(2n)).toBe(2);
	});

	it.each([toU8, toU16, toU32])('preserves coercion and range errors with %s', (convert) => {
		expect(() => convert('  ')).toThrow(TypeError);
		expect(() => convert('Infinity')).toThrow(TypeError);
		expect(() => convert(true)).toThrow(RangeError);
		expect(() => convert(null)).toThrow(RangeError);
		expect(() => convert('1.5')).toThrow(RangeError);
	});
});
