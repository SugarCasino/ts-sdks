// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { type Game, GAMES } from '@sugarcasino/sdk/games';
import { POSITIVE_INTEGER_PATTERN } from './amount.js';

/** Upper bound on provider pages read by one tool call, so a provider cannot paginate forever. */
export const MAX_PROVIDER_PAGES: number = 100;

export function requireChoice<T extends string>({
	value,
	choices,
	fieldName,
	createError,
}: {
	value: unknown;
	choices: ReadonlyArray<T>;
	fieldName: string;
	createError?: () => Error;
}): T {
	const choice = choices.find((candidate) => candidate === value);
	if (choice != null) {
		return choice;
	}
	throw (
		createError?.() ?? new TypeError(`Invalid ${fieldName}. Choose one of: ${choices.join(', ')}.`)
	);
}

export function requireString({ value, fieldName }: { value: unknown; fieldName: string }): string {
	if (typeof value === 'string' && value.trim()) {
		return value.trim();
	}
	throw new TypeError(`Missing required field: ${fieldName}.`);
}

export function requireNextCursor(
	cursor: string | null | undefined,
	seenCursors: Set<string>,
	errorMessage: string,
): string {
	if (cursor == null || cursor === '' || seenCursors.has(cursor)) {
		throw new Error(errorMessage);
	}
	if (seenCursors.size + 1 >= MAX_PROVIDER_PAGES) {
		throw new Error(
			`The provider returned more than ${MAX_PROVIDER_PAGES} pages. Narrow the request and retry.`,
		);
	}
	seenCursors.add(cursor);
	return cursor;
}

export function requireGame(value: unknown): Game {
	const game = requireString({ value, fieldName: 'game' });
	return requireChoice({
		value: game,
		choices: GAMES,
		fieldName: 'game',
		createError: () =>
			new RangeError(`Unsupported game: ${game}. Use one of: ${GAMES.join(', ')}.`),
	});
}

export function toPositiveInteger({
	value,
	fieldName,
}: {
	value: unknown;
	fieldName: string;
}): number | bigint {
	if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
		return value;
	}
	if (typeof value === 'string' && POSITIVE_INTEGER_PATTERN.test(value)) {
		return BigInt(value);
	}
	throw new TypeError(`Missing or invalid ${fieldName}. Provide a positive integer.`);
}

export function requireNumber({ value, fieldName }: { value: unknown; fieldName: string }): number {
	if (typeof value === 'number' && Number.isFinite(value)) {
		return value;
	}
	throw new TypeError(`Missing or invalid numeric field: ${fieldName}.`);
}

export function requireNumberArray({
	value,
	fieldName,
}: {
	value: unknown;
	fieldName: string;
}): Array<number> {
	if (
		Array.isArray(value) &&
		value.length > 0 &&
		value.every(
			(item: unknown): item is number => typeof item === 'number' && Number.isFinite(item),
		)
	) {
		return value;
	}
	throw new TypeError(`Missing or invalid numeric array field: ${fieldName}.`);
}
