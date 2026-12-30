import type { SuiClientTypes } from '@mysten/sui/client';
import { fromMoveFloat, isMoveFloat, parseSugarEvent } from '@sugarcasino/sdk/utils';
import type { EventLogRow, SugarEventType } from '@/lib/sugar-types';

const textDecoder = new TextDecoder();

function formatCoinType(value: unknown): string {
	return value != null &&
		typeof value === 'object' &&
		'name' in value &&
		typeof value.name === 'string'
		? value.name
		: 'unknown';
}

function decodeByteArray(value: unknown) {
	if (!Array.isArray(value)) {
		return String(value);
	}

	try {
		return textDecoder.decode(
			new Uint8Array(value.filter((item): item is number => typeof item === 'number')),
		);
	} catch {
		return JSON.stringify(value);
	}
}

function formatVecMap(value: unknown) {
	if (
		typeof value !== 'object' ||
		value == null ||
		!('contents' in value) ||
		!Array.isArray(value.contents)
	) {
		return '';
	}

	return value.contents
		.map((entry: { key: string; value: unknown }) => {
			return `${entry.key}: ${decodeByteArray(entry.value)}`;
		})
		.join(' | ');
}

function formatGameDetails(value: Record<string, unknown>) {
	return Object.entries(value)
		.map(([key, parsedValue]) => `${key}: ${String(parsedValue)}`)
		.join(' | ');
}

function formatOraclePrice(value: unknown) {
	if (!isMoveFloat(value)) {
		return 'N/A';
	}

	const parsed = fromMoveFloat(value);
	if (!Number.isFinite(parsed)) {
		return 'N/A';
	}

	return parsed.toLocaleString(undefined, {
		maximumFractionDigits: 8,
	});
}

function createRow(
	digest: string,
	eventType: SugarEventType,
	payload: Record<string, unknown>,
	details: string,
	options: Pick<EventLogRow, 'actor' | 'gameId'> = {},
): EventLogRow {
	return {
		id: `${digest}-${eventType}-${crypto.randomUUID()}`,
		timestamp: new Date().toISOString(),
		eventType,
		digest,
		details,
		raw: payload,
		...options,
	};
}

function createEventRow(digest: string, event: SuiClientTypes.Event): EventLogRow | null {
	const sugarEvent = parseSugarEvent({ event });
	if (!sugarEvent) {
		return null;
	}

	const payload = sugarEvent.event.data as Record<string, unknown>;
	const gameDetails = 'gameDetails' in sugarEvent ? sugarEvent.gameDetails : undefined;
	const eventType = sugarEvent.event.type;
	const creatorIsTails = Boolean(payload['creator_is_tails']);
	const details = [
		`game: ${sugarEvent.game}`,
		...(eventType === 'BetResultEvent'
			? [
					`coin: ${formatCoinType(payload['coin_type'])}`,
					`stake: ${String(payload['stake_amount'])}`,
					`outcome: ${String(payload['outcome_amount'])}`,
					`unsafe oracle price: ${formatOraclePrice(payload['unsafe_oracle_usd_coin_price'])}`,
					`adjusted oracle price: ${formatOraclePrice(payload['adjusted_oracle_usd_coin_price'])}`,
					gameDetails ? formatGameDetails(gameDetails) : '',
					formatVecMap(payload['metadata']),
				]
			: eventType === 'GameCreatedEvent'
				? [
						`creator side: ${creatorIsTails ? 'tails' : 'heads'}`,
						`stake: ${String(payload['stake_per_player'])}`,
						`private: ${String(payload['is_private'])}`,
					]
				: eventType === 'GameResolvedEvent'
					? [
							`winner: ${String(payload['winner'])}`,
							`pot: ${String(payload['total_pot'])}`,
							`payout: ${String(payload['payout_amount'])}`,
						]
					: [
							`stake: ${String(payload['stake_per_player'])}`,
							`private: ${String(payload['is_private'])}`,
						]),
	]
		.filter(Boolean)
		.join(' | ');

	console.log(`Sugar ${eventType}`, payload);
	return createRow(digest, eventType, payload, details, {
		actor: String(payload['player'] ?? payload['winner'] ?? payload['creator']),
		...(typeof payload['game_id'] === 'string' ? { gameId: payload['game_id'] } : {}),
	});
}

export function parseSugarEvents(digest: string, events: Array<SuiClientTypes.Event> | undefined) {
	return (events ?? [])
		.map((event) => createEventRow(digest, event))
		.filter((row): row is EventLogRow => row != null);
}
