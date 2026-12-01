// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizeStructTag, SUI_DECIMALS, SUI_TYPE_ARG } from '@mysten/sui/utils';
import { GAMES } from '@sugarcasino/sdk/games';
import { parseGameEvent, parseSugarEvent } from '@sugarcasino/sdk/utils';
import { formatAmount, formatBaseUnitAmount, isAmountFieldName, isRecord } from '../utils/index.js';
import type {
	DryRunEventSummary,
	DryRunSummary,
	JsonValue,
	RawDryRunResult,
	TransactionSummaryFormattingContext,
} from './types.js';

function getDryRunTransaction(
	dryRun: RawDryRunResult,
): NonNullable<RawDryRunResult['Transaction']> {
	return dryRun.FailedTransaction ?? dryRun.Transaction;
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

function collectStrings({ value, path }: { value: unknown; path: Array<string> }): Array<string> {
	if (!isRecord(value)) {
		return [];
	}

	return path.flatMap((key) => {
		const next = value[key];
		if (typeof next === 'string' && next.trim()) {
			return [next.trim()];
		}
		if (Array.isArray(next)) {
			return next.filter((item): item is string => typeof item === 'string');
		}
		if (isRecord(next)) {
			return collectStrings({ value: next, path });
		}
		return [];
	});
}

export function extractDryRunErrors(dryRun: RawDryRunResult): Array<string> {
	const source = getDryRunTransaction(dryRun);
	const errorSources = [source, source.effects, source.effects.status];

	const errors = errorSources.flatMap((item) =>
		collectStrings({ value: item, path: ['error', 'cleverError', 'message'] }),
	);
	return [...new Set(errors)];
}

function stringField({
	record,
	key,
}: {
	record: Record<string, unknown>;
	key: string;
}): string | undefined {
	const value = record[key];
	return typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint'
		? String(value)
		: undefined;
}

function gasUsedSummary({
	effects,
	decimals,
}: {
	effects: unknown;
	decimals?: number | undefined;
}): DryRunSummary['gasUsed'] {
	const gasUsed = isRecord(effects) ? effects['gasUsed'] : undefined;
	if (!isRecord(gasUsed)) {
		return {
			computation: null,
			storage: null,
			rebate: null,
			nonRefundableStorageFee: null,
			net: null,
		};
	}

	const computation = stringField({ record: gasUsed, key: 'computationCost' });
	const storage = stringField({ record: gasUsed, key: 'storageCost' });
	const rebate = stringField({ record: gasUsed, key: 'storageRebate' });
	const nonRefundableStorageFee = stringField({ record: gasUsed, key: 'nonRefundableStorageFee' });
	const net =
		computation != null &&
		computation !== '' &&
		storage != null &&
		storage !== '' &&
		rebate != null &&
		rebate !== ''
			? String(-(BigInt(computation) + BigInt(storage) - BigInt(rebate)))
			: undefined;

	return {
		computation: formatAmount({ value: computation, decimals }),
		storage: formatAmount({ value: storage, decimals }),
		rebate: formatAmount({ value: rebate, decimals }),
		nonRefundableStorageFee: formatAmount({ value: nonRefundableStorageFee, decimals }),
		net: formatAmount({ value: net, decimals }),
	};
}

function eventFields({
	fields,
	decimals,
}: {
	fields: Record<string, unknown>;
	decimals?: number | undefined;
}): Record<string, JsonValue> {
	const formattedFields: Record<string, JsonValue> = { __proto__: null };
	for (const key in fields) {
		if (!Object.hasOwn(fields, key)) {
			continue;
		}

		const value = fields[key];
		const jsonValue = toJsonValue(value);
		if (jsonValue === undefined) {
			continue;
		}

		formattedFields[key] = jsonValue;
		if (isAmountFieldName(key)) {
			const displayValue = formatAmount({ value, decimals });
			if (displayValue) {
				formattedFields[`${key}_display`] = displayValue.display;
			}
		}
	}
	return formattedFields;
}

function matchBetResult(eventType: string): ReturnType<typeof parseGameEvent> {
	const standardBetResult = /::BetResultEvent<[^>]+::([^:<>,]+)::Game>/u.exec(eventType);
	const gameName = standardBetResult?.[1]?.replaceAll('_', '-');
	const game = GAMES.find((known) => known === gameName);
	return game
		? {
				game,
				event: 'BetResultEvent',
			}
		: null;
}

function summarizeDryRunEvent({
	event,
	decimals,
}: {
	event: unknown;
	decimals?: number | undefined;
}): DryRunEventSummary | null {
	if (!isRecord(event)) {
		return null;
	}

	const eventType =
		typeof event['eventType'] === 'string'
			? event['eventType']
			: typeof event['type'] === 'string'
				? event['type']
				: 'unknown';
	const baseSummary = {
		type: eventType,
	};
	const module =
		typeof event['module'] === 'string'
			? event['module']
			: eventType.includes('::core::')
				? 'core'
				: eventType.includes('::pvp_coinflip::')
					? 'pvp_coinflip'
					: '';
	const envelope = { eventType, module };
	if (module && event['bcs'] instanceof Uint8Array) {
		try {
			const sugarEvent = parseSugarEvent({ ...envelope, bcs: event['bcs'] });
			if (sugarEvent) {
				const data = sugarEvent.event.data;
				const details = 'gameDetails' in sugarEvent ? sugarEvent.gameDetails : undefined;
				return {
					...baseSummary,
					game: sugarEvent.game,
					event: sugarEvent.event.type,
					fields: eventFields({
						fields: { ...data, ...(details ? { game_details: details, ...details } : {}) },
						decimals,
					}),
				};
			}
			if (matchBetResult(eventType)) {
				return null;
			}
		} catch {
			// Fall back to API-provided JSON when the BCS payload cannot be decoded.
		}
	}

	const json = isRecord(event['json'])
		? event['json']
		: isRecord(event['parsedJson'])
			? event['parsedJson']
			: null;
	if (!json) {
		return null;
	}

	let gameEvent: ReturnType<typeof parseGameEvent> = null;
	if (module) {
		try {
			gameEvent = parseGameEvent(envelope);
		} catch {
			// Some JSON-only events expose the game only in the Move type string.
		}
		gameEvent ??= matchBetResult(eventType);
	}
	return {
		...baseSummary,
		...(gameEvent ? { game: gameEvent.game, event: gameEvent.event } : {}),
		fields: eventFields({ fields: json, decimals }),
	};
}

export function summarizeDryRun({
	dryRun,
	context = {},
	coins = [],
}: {
	dryRun: RawDryRunResult;
	coins?: Array<{ coinType: string; decimals: number }>;
	context?: TransactionSummaryFormattingContext | undefined;
}): DryRunSummary {
	const transaction = getDryRunTransaction(dryRun);
	const { effects } = transaction;
	const { success, error: statusError } = effects.status;
	const error = statusError?.message ?? null;
	const decimalsByType = new Map([
		...coins.map((coin) => [normalizeStructTag(coin.coinType), coin.decimals] as const),
		[normalizeStructTag(SUI_TYPE_ARG), SUI_DECIMALS] as const,
	]);
	const balanceChanges = transaction.balanceChanges.map((change) => {
		const decimals = decimalsByType.get(normalizeStructTag(change.coinType));
		return {
			address: change.address,
			coinType: change.coinType,
			amount: {
				raw: change.amount,
				display:
					decimals == null
						? `${change.amount} base units`
						: formatBaseUnitAmount({ value: change.amount, decimals }),
			},
		};
	});
	const events = transaction.events.reduce<Array<DryRunEventSummary>>((summaries, event) => {
		const summary = summarizeDryRunEvent({ event, decimals: context.coinDecimals });
		if (summary) {
			summaries.push(summary);
		}
		return summaries;
	}, []);

	return {
		success,
		error,
		gasUsed: gasUsedSummary({ effects, decimals: SUI_DECIMALS }),
		balanceChanges,
		events,
	};
}
