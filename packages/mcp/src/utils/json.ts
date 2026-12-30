// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { isRecord } from './record.js';

export type JsonValue =
	| string
	| number
	| boolean
	| null
	| Array<JsonValue>
	| { [key: string]: JsonValue };

/** Indented JSON text, with bigint values written as strings. */
export function stringifyJson(value: unknown): string {
	return JSON.stringify(
		value,
		(_key, item: unknown) => (typeof item === 'bigint' ? item.toString() : item),
		2,
	);
}

export function toJsonValue(value: unknown): JsonValue | undefined {
	if (value == null || typeof value === 'string' || typeof value === 'boolean') {
		return value ?? null;
	}
	if (typeof value === 'number') {
		return Number.isFinite(value) ? value : String(value);
	}
	if (typeof value === 'bigint') {
		return value.toString();
	}
	if (value instanceof Uint8Array) {
		return Array.from(value);
	}
	if (Array.isArray(value)) {
		const jsonValues: Array<JsonValue> = [];
		for (const item of value) {
			const jsonValue = toJsonValue(item);
			if (jsonValue !== undefined) {
				jsonValues.push(jsonValue);
			}
		}
		return jsonValues;
	}
	if (isRecord(value)) {
		const jsonRecord: Record<string, JsonValue> = { __proto__: null };
		for (const key in value) {
			if (Object.hasOwn(value, key)) {
				const jsonValue = toJsonValue(value[key]);
				if (jsonValue !== undefined) {
					jsonRecord[key] = jsonValue;
				}
			}
		}
		return jsonRecord;
	}
	return undefined;
}
