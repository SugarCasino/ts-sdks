// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { MoveFloat } from '../types/index.js';

const MOVE_I64_BITS = 64;
const MOVE_FLOAT_MANTISSA_FRACTION_BITS = 52;
const UNSIGNED_INTEGER_PATTERN = /^\d+$/u;

/**
 * Checks whether a value is a generated Move `i64` wrapper.
 *
 * Generated bindings represent signed 64-bit integers as an object containing a raw
 * two's-complement `bits` string.
 *
 * @param value Value to inspect.
 * @returns Whether `value` has the generated Move `i64` shape.
 */
export function isMoveI64(value: unknown): value is MoveFloat['exp'] {
	return (
		typeof value === 'object' && value != null && 'bits' in value && typeof value.bits === 'string'
	);
}

/**
 * Checks whether a value is a generated Move `Float` struct.
 *
 * @param value Value to inspect.
 * @returns Whether `value` has the generated Move float shape.
 */
export function isMoveFloat(value: unknown): value is MoveFloat {
	if (typeof value !== 'object' || value == null) {
		return false;
	}

	return (
		'mant' in value &&
		'exp' in value &&
		'is_negative' in value &&
		typeof value.mant === 'string' &&
		isMoveI64(value.exp) &&
		typeof value.is_negative === 'boolean'
	);
}

/**
 * Converts a generated Move `i64` wrapper into a JavaScript number.
 *
 * The generated bindings expose signed 64-bit integers through a `{ bits }` field that stores the
 * raw two's-complement bit pattern. This helper reinterprets those bits as a signed `i64` and
 * returns a plain JS number.
 *
 * @param i64 Generated Move `i64` value, typically used for float exponents.
 * @returns The signed 64-bit value as a JavaScript number.
 * @throws TypeError when `bits` is not an unsigned integer string.
 */
export function fromMoveI64(i64: MoveFloat['exp']): number {
	if (!isMoveI64(i64) || !UNSIGNED_INTEGER_PATTERN.test(i64.bits)) {
		throw new TypeError('A Move i64 needs `bits` as an unsigned integer string.');
	}
	return Number(BigInt.asIntN(MOVE_I64_BITS, BigInt(i64.bits)));
}

/**
 * Converts a generated Move `Float` struct into a JavaScript number.
 *
 * Sugar float values are represented as a sign flag, an unsigned mantissa, and a Move `i64`
 * exponent. This helper rebuilds the numeric value using the same normalization expected by the
 * on-chain format and applies the sign at the end. Missing mantissas are treated as `0`, and a zero
 * mantissa returns `0`.
 *
 * @param float Generated Move float value with `mant`, `exp`, and `is_negative`.
 * @returns The decoded floating-point value as a JavaScript number.
 */
export function fromMoveFloat(float: MoveFloat): number {
	const mantissa = BigInt(float.mant ?? 0);
	if (mantissa === 0n) {
		return 0;
	}
	const exponent = fromMoveI64(float.exp) - MOVE_FLOAT_MANTISSA_FRACTION_BITS;
	const magnitude = Number(mantissa) * 2 ** exponent;
	return float.is_negative ? -magnitude : magnitude;
}

/**
 * Returns the value when it is a finite JavaScript number and throws otherwise.
 *
 * This is only used for helpers that accept raw `number` input before applying additional integer
 * or range validation.
 */
function requireFiniteNumber({
	value,
	errorMessage,
}: {
	value: unknown;
	errorMessage: string;
}): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		throw new TypeError(`${errorMessage}: ${String(value)}`);
	}
	return value;
}

/**
 * Normalizes a value into a non-negative `bigint`.
 *
 * Finite numbers are truncated toward zero before conversion, so `5.9` becomes `5n` and `-0.9`
 * becomes `0n`. Strings follow native `BigInt()` parsing, including surrounding whitespace, empty
 * or whitespace-only strings (zero), and hexadecimal, octal, and binary prefixes. Booleans convert
 * to `1n` or `0n`. The converted value must be non-negative.
 *
 * @param value Value to normalize.
 * @returns A non-negative `bigint`.
 * @throws TypeError for an unsupported type, a non-finite number, or a string that BigInt cannot
 *   parse.
 * @throws When the normalized value is negative.
 */
export function toBigInt(value: unknown): bigint {
	let result: bigint;

	try {
		if (typeof value === 'bigint' || typeof value === 'string' || typeof value === 'boolean') {
			result = BigInt(value);
		} else {
			const finite = requireFiniteNumber({
				value,
				errorMessage: 'Value must be a bigint, number, integer string, or boolean',
			});
			result = BigInt(Math.trunc(finite));
		}
	} catch {
		throw new TypeError(
			`Value must be a bigint, number, integer string, or boolean: ${String(value)}`,
		);
	}

	if (result < 0n) {
		throw new RangeError(`Value must be non-negative: ${String(value)}`);
	}

	return result;
}

/**
 * Validates and normalizes a bounded unsigned integer.
 *
 * Uses JavaScript `Number()` coercion and treats blank strings as non-numeric.
 *
 * @param options Value, inclusive upper bound, and Move integer label used in error messages.
 * @returns The validated integer as a JavaScript `number`.
 * @throws TypeError if coercion fails or produces a non-finite number, or for blank strings.
 * @throws RangeError for booleans, `null`, fractional results, or results outside the range.
 */
function toBoundedInt({
	value,
	max,
	typeName,
}: {
	value: unknown;
	max: number;
	typeName: string;
}): number {
	const num = requireFiniteNumber({
		value: typeof value === 'string' && value.trim() === '' ? NaN : Number(value),
		errorMessage: 'Value must be a finite number or integer string',
	});
	if (
		typeof value === 'boolean' ||
		value == null ||
		!Number.isInteger(num) ||
		num < 0 ||
		num > max
	) {
		throw new RangeError(`Value must be a ${typeName} integer (0-${max}): ${String(value)}`);
	}

	return num;
}

/**
 * Validates that a value can be safely used as a Move `u8` in the `0..255` range.
 *
 * Uses JavaScript `Number()` coercion, which accepts forms such as `' 2 '`, `'0x10'`, and `'1e2'`
 * as well as in-range bigints. Blank strings are rejected.
 *
 * @param value Value to coerce and validate.
 * @returns The validated `u8` value as a JavaScript `number`.
 * @throws TypeError if coercion fails or produces a non-finite number, or for blank strings.
 * @throws RangeError for booleans, `null`, fractional results, or results outside `0..255`.
 */
export function toU8(value: unknown): number {
	return toBoundedInt({ value, max: 255, typeName: 'u8' });
}

/**
 * Validates that a value can be safely used as a Move `u16` in the `0..65535` range.
 *
 * Uses JavaScript `Number()` coercion, which accepts forms such as `' 2 '`, `'0x10'`, and `'1e2'`
 * as well as in-range bigints. Blank strings are rejected.
 *
 * @param value Value to coerce and validate.
 * @returns The validated `u16` value as a JavaScript `number`.
 * @throws TypeError if coercion fails or produces a non-finite number, or for blank strings.
 * @throws RangeError for booleans, `null`, fractional results, or results outside `0..65535`.
 */
export function toU16(value: unknown): number {
	return toBoundedInt({ value, max: 65535, typeName: 'u16' });
}

/**
 * Validates that a value can be safely used as a Move `u32` in the `0..4294967295` range.
 *
 * Uses JavaScript `Number()` coercion, which accepts forms such as `' 2 '`, `'0x10'`, and `'1e2'`
 * as well as in-range bigints. Blank strings are rejected.
 *
 * @param value Value to coerce and validate.
 * @returns The validated `u32` value as a JavaScript `number`.
 * @throws TypeError if coercion fails or produces a non-finite number, or for blank strings.
 * @throws RangeError for booleans, `null`, fractional results, or results outside `0..4294967295`.
 */
export function toU32(value: unknown): number {
	return toBoundedInt({ value, max: 4_294_967_295, typeName: 'u32' });
}
