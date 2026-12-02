// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SuiGrpcClient } from '@mysten/sui/grpc';
import {
	isValidStructTag,
	isValidSuiObjectId,
	normalizeStructTag,
	normalizeSuiAddress,
	parseStructTag,
	SUI_DECIMALS,
	SUI_TYPE_ARG,
} from '@mysten/sui/utils';
import type { SugarNetwork } from '@sugarcasino/sdk';
import type { StandardGame } from '@sugarcasino/sdk/games';
import { parseGameEvent, parseSugarEvent } from '@sugarcasino/sdk/utils';
import { formatAmount, formatCoinBalance, isAmountFieldName, isRecord } from '../utils/index.js';
import type {
	DryRunEventSummary,
	DryRunSummary,
	JsonValue,
	RawDryRunResult,
	TransactionSummaryFormattingContext,
} from './types.js';

/**
 * Each standard game's witness, the type argument of its
 * `core::BetResultEvent<pkg::game::Witness>`.
 */
const GAME_WITNESSES = {
	coinflip: 'CoinFlip',
	keno: 'Keno',
	limbo: 'Limbo',
	plinko: 'Plinko',
	range: 'Range',
	soccer: 'Soccer',
	wheel: 'Wheel',
} as const satisfies Record<StandardGame, string>;

/** MVR names of the Move types whose addresses a decoded Sugar event must come from. */
const SUGAR_EVENT_TYPES: ReadonlyArray<string> = [
	'@suigar/core::core::BetResultEvent',
	...Object.entries(GAME_WITNESSES).map(
		([game, witness]) => `@suigar/${game}::${game}::${witness}`,
	),
	...['GameCreatedEvent', 'GameResolvedEvent', 'GameCancelledEvent'].map(
		(event) => `@suigar/pvp-coinflip::pvp_coinflip::${event}`,
	),
];

type SugarEventPackages = { packageIds: Array<string>; unresolved: Array<string> };

const sugarEventPackages = new Map<SugarNetwork, Promise<SugarEventPackages>>();

/**
 * Resolves the original (defining) package addresses of the Sugar event types through MVR. Event
 * types keep the address of the package version that defined them, so the upgraded package IDs that
 * transactions call cannot be used. A complete result is cached for the process; a failed or
 * partial one is dropped so the next dry-run retries.
 */
export function resolveSugarEventPackages({
	network,
	mvr,
}: {
	network: SugarNetwork;
	mvr: Pick<SuiGrpcClient['core']['mvr'], 'resolveType'>;
}): Promise<SugarEventPackages> {
	const cached = sugarEventPackages.get(network);
	if (cached) {
		return cached;
	}
	// Requests started together share one MVR bulk lookup.
	const pending = Promise.allSettled(
		SUGAR_EVENT_TYPES.map((type) => mvr.resolveType({ type })),
	).then((results) => {
		const packageIds: Array<string> = [];
		const unresolved: Array<string> = [];
		for (const [index, result] of results.entries()) {
			const address =
				result.status === 'fulfilled' && isValidStructTag(result.value.type)
					? parseStructTag(result.value.type).address
					: null;
			if (address == null) {
				unresolved.push(SUGAR_EVENT_TYPES[index]!);
			} else {
				packageIds.push(address);
			}
		}
		if (unresolved.length > 0) {
			sugarEventPackages.delete(network);
		}
		return { packageIds, unresolved };
	});
	sugarEventPackages.set(network, pending);
	return pending;
}

/** The resolved Sugar addresses plus package IDs the caller's SDK config names explicitly. */
export function sugarEventPackageIds({
	resolved,
	config,
}: {
	resolved: ReadonlyArray<string>;
	config: { packageIds: Record<string, string | undefined> };
}): Array<string> {
	const configured = Object.values(config.packageIds).filter(
		(id): id is string => id != null && isValidSuiObjectId(id),
	);
	return [...resolved, ...configured];
}

/** Clears cached MVR resolutions. For tests. */
export function clearSugarEventPackages(): void {
	sugarEventPackages.clear();
}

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

/**
 * Reads the game of a `BetResultEvent` from its witness type argument's module, whatever the
 * witness struct is called. The type, unlike the event's calling module, names the game for
 * certain.
 */
function betResultWitness(eventType: string): { module: string; address: string } | null {
	if (!isValidStructTag(eventType)) {
		return null;
	}
	const {
		name,
		typeParams: [witness],
	} = parseStructTag(eventType);
	if (
		name !== 'BetResultEvent' ||
		typeof witness !== 'object' ||
		!Object.hasOwn(GAME_WITNESSES, witness.module)
	) {
		return null;
	}
	return { module: witness.module, address: normalizeSuiAddress(witness.address) };
}

function tryParseGameEvent(
	...args: Parameters<typeof parseGameEvent>
): ReturnType<typeof parseGameEvent> {
	try {
		return parseGameEvent(...args);
	} catch {
		return null;
	}
}

function summarizeDryRunEvent({
	event,
	decimals,
	packageIds,
}: {
	event: unknown;
	decimals?: number | undefined;
	packageIds?: ReadonlyArray<string> | undefined;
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
	const witness = betResultWitness(eventType);
	const envelope = { eventType, module: witness?.module ?? module };
	const options = { packageIds };
	// Drop look-alike Sugar events from packages outside the resolved Sugar addresses. The witness
	// address is checked here because the SDK parser checks it only for a witness named `Game`.
	if (
		envelope.module &&
		packageIds != null &&
		(witness != null || tryParseGameEvent(envelope) != null) &&
		(tryParseGameEvent(envelope, options) == null ||
			(witness != null && !packageIds.some((id) => normalizeSuiAddress(id) === witness.address)))
	) {
		return null;
	}
	if (envelope.module && event['bcs'] instanceof Uint8Array) {
		try {
			const sugarEvent = parseSugarEvent({ ...envelope, bcs: event['bcs'] }, options);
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
			if (witness) {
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

	const gameEvent = envelope.module ? tryParseGameEvent(envelope, options) : null;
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
	packageIds,
}: {
	dryRun: RawDryRunResult;
	coins?: Array<{ coinType: string; decimals: number }>;
	context?: TransactionSummaryFormattingContext | undefined;
	/** Addresses Sugar events must come from; omit only to decode without a package check. */
	packageIds?: ReadonlyArray<string> | undefined;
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
				display: formatCoinBalance(change.amount, decimals),
			},
		};
	});
	const events = transaction.events.reduce<Array<DryRunEventSummary>>((summaries, event) => {
		const summary = summarizeDryRunEvent({ event, decimals: context.coinDecimals, packageIds });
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
