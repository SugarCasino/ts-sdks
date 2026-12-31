// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { SuiClientTypes } from '@mysten/sui/client';
import {
	MOVE_STDLIB_ADDRESS,
	normalizeSuiAddress,
	SUI_FRAMEWORK_ADDRESS,
	SUI_TYPE_ARG,
} from '@mysten/sui/utils';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { GAME_DETAIL_BCS } from '../../../src/bcs/game-detail.js';
import { GameCancelledEvent } from '../../../src/contracts/pvp-coinflip/pvp_coinflip.js';
import type { BetResultGameDetails, BetResultSugarEvent } from '../../../src/types/event.type.js';
import type { GameDetail, GameDetails } from '../../../src/types/game-details.type.js';
import { type Game, GAME_EVENTS, type SugarGameEvent } from '../../../src/types/game.type.js';
import {
	parseBetResultGame,
	parseCoinType,
	parseGameDetails,
	parseGameEvent,
	parseSugarEvent,
} from '../../../src/utils/index.js';
import { encodeFloat, encodeString, writeU64 } from '../../utils.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const eventSender = testAddress('a');
const gameId = testAddress('b');
const creator = testAddress('c');
const pvpPackageId = testAddress('d');

// Real game witness types from the deployed packages, the type argument of `core::BetResultEvent`.
const GAME_WITNESSES = {
	coinflip: 'coinflip::CoinFlip',
	keno: 'keno::Keno',
	limbo: 'limbo::Limbo',
	plinko: 'plinko::Plinko',
	range: 'range::Range',
	soccer: 'soccer::Soccer',
	wheel: 'wheel::Wheel',
} as const;

function gameDetails(contents: Array<{ key: string; value: Array<number> }>): BetResultGameDetails {
	return { contents };
}

function createEvent(options: { eventType: string; module: string }): SuiClientTypes.Event {
	return {
		packageId: '0xb35c5f286c443752afc8ccb40125a578a4f32df35617170ccfa17fe180ab80ea',
		module: options.module,
		sender: eventSender,
		eventType: options.eventType,
		bcs: new Uint8Array(),
		json: null,
	};
}

function betResult(eventPackage: string, gamePackage: string) {
	return createEvent({
		module: 'coinflip',
		eventType: `${eventPackage}::core::BetResultEvent<${gamePackage}::coinflip::CoinFlip>`,
	});
}

function pvp(eventPackage: string) {
	return createEvent({
		module: 'pvp_coinflip',
		eventType: `${eventPackage}::pvp_coinflip::GameResolvedEvent<${SUI_TYPE_ARG}>`,
	});
}

describe('parseGameEvent', () => {
	it('models valid game and event combinations as a discriminated union', () => {
		expectTypeOf<SugarGameEvent>().toEqualTypeOf<
			| {
					game: 'coinflip' | 'keno' | 'limbo' | 'plinko' | 'range' | 'soccer' | 'wheel';
					event: 'BetResultEvent';
			  }
			| {
					game: 'pvp-coinflip';
					event: 'BetResultEvent' | 'GameCreatedEvent' | 'GameResolvedEvent' | 'GameCancelledEvent';
			  }
		>();
	});

	it('accepts a minimal event envelope and rejects an unsupported game identifier', () => {
		expect(
			parseGameEvent({
				event: {
					module: 'coinflip',
					eventType: `${MOVE_STDLIB_ADDRESS}::core::BetResultEvent`,
				},
			}),
		).toEqual({
			game: 'coinflip',
			event: 'BetResultEvent',
		});
		expect(
			parseGameEvent({
				event: {
					module: 'core',
					eventType: `${MOVE_STDLIB_ADDRESS}::core::BetResultEvent<unsupported>`,
				},
			}),
		).toBeNull();
		expect(
			parseSugarEvent({
				event: {
					module: 'coinflip',
					eventType: `${MOVE_STDLIB_ADDRESS}::core::BetResultEvent`,
				},
			}),
		).toBeNull();
	});

	it('parses standard bet result events', () => {
		expect(
			parseGameEvent({
				event: createEvent({
					module: 'coinflip',
					eventType:
						'0xf391858d2a08473e8d4defcc8df89976bd7b123d3865c6b9341b237f7853dbbc::core::BetResultEvent<0xb35c5f286c443752afc8ccb40125a578a4f32df35617170ccfa17fe180ab80ea::coinflip::CoinFlip>',
				}),
			}),
		).toEqual({
			game: 'coinflip',
			event: 'BetResultEvent',
		});
	});

	it('parses every supported pvp game event from GAME_EVENTS', () => {
		for (const eventName of GAME_EVENTS.filter((name) => name !== 'BetResultEvent')) {
			expect(
				parseGameEvent({
					event: createEvent({
						module: 'pvp_coinflip',
						eventType: `0xb43cf6583c0c15315c7e66f173af4be79ac40c38aad1fd92ec08638ab2026202::pvp_coinflip::${eventName}<${SUI_TYPE_ARG}>`,
					}),
				}),
			).toEqual({
				game: 'pvp-coinflip',
				event: eventName,
			});
		}
	});

	it('parses every supported standard bet result game family', () => {
		for (const [game, witness] of Object.entries(GAME_WITNESSES)) {
			expect(
				parseGameEvent({
					event: createEvent({
						module: game,
						eventType: `0xf391858d2a08473e8d4defcc8df89976bd7b123d3865c6b9341b237f7853dbbc::core::BetResultEvent<0xb35c5f286c443752afc8ccb40125a578a4f32df35617170ccfa17fe180ab80ea::${witness}>`,
					}),
				}),
			).toEqual({
				game,
				event: 'BetResultEvent',
			});
		}
	});

	it('returns null when a supported event name cannot be mapped to a game', () => {
		expect(
			parseGameEvent({
				event: createEvent({
					module: 'core',
					eventType: `0xf391858d2a08473e8d4defcc8df89976bd7b123d3865c6b9341b237f7853dbbc::core::BetResultEvent<${MOVE_STDLIB_ADDRESS}::vector::Vector>`,
				}),
			}),
		).toBeNull();
	});

	it('returns null for non-game event types', () => {
		expect(
			parseGameEvent({
				event: createEvent({
					module: 'coin',
					eventType: `${SUI_FRAMEWORK_ADDRESS}::coin::CoinMetadata<${SUI_FRAMEWORK_ADDRESS}::sui::SUI>`,
				}),
			}),
		).toBeNull();
	});

	it('returns null for unsupported event names even if the module looks valid', () => {
		expect(
			parseGameEvent({
				event: createEvent({
					module: 'coinflip',
					eventType: `0xb35c5f286c443752afc8ccb40125a578a4f32df35617170ccfa17fe180ab80ea::coinflip::UnexpectedEvent<${SUI_FRAMEWORK_ADDRESS}::sui::SUI>`,
				}),
			}),
		).toBeNull();
	});

	it('returns null when a standard game emits a PvP-only event name', () => {
		expect(
			parseGameEvent({
				event: createEvent({
					module: 'coinflip',
					eventType: `0xb35c5f286c443752afc8ccb40125a578a4f32df35617170ccfa17fe180ab80ea::coinflip::GameCreatedEvent<${SUI_FRAMEWORK_ADDRESS}::sui::SUI>`,
				}),
			}),
		).toBeNull();
	});

	it('resolves a core bet result from its qualified game marker', () => {
		expect(
			parseGameEvent({
				event: {
					module: 'core',
					eventType: `${MOVE_STDLIB_ADDRESS}::core::BetResultEvent<${SUI_FRAMEWORK_ADDRESS}::coinflip::CoinFlip>`,
				},
			}),
		).toEqual({
			game: 'coinflip',
			event: 'BetResultEvent',
		});
	});

	it('parses a pvp event with underscore module names into kebab-case game ids', () => {
		expect(
			parseGameEvent({
				event: createEvent({
					module: 'pvp_coinflip',
					eventType: `0xb43cf6583c0c15315c7e66f173af4be79ac40c38aad1fd92ec08638ab2026202::pvp_coinflip::GameResolvedEvent<${SUI_FRAMEWORK_ADDRESS}::sui::SUI>`,
				}),
			}),
		).toEqual({
			game: 'pvp-coinflip',
			event: 'GameResolvedEvent',
		});
	});

	it('rejects events outside the provided Sugar packages', () => {
		const core = testAddress('1');
		const game = testAddress('2');
		const other = testAddress('9');
		const packageIds = [core, game, pvpPackageId];
		expect(parseGameEvent({ event: betResult(core, game), packageIds })).toEqual({
			game: 'coinflip',
			event: 'BetResultEvent',
		});
		expect(parseGameEvent({ event: betResult(other, game), packageIds })).toBeNull();
		expect(parseGameEvent({ event: betResult(core, other), packageIds })).toBeNull();
		expect(parseGameEvent({ event: betResult(other, other) })).toEqual({
			game: 'coinflip',
			event: 'BetResultEvent',
		});
		expect(
			parseGameEvent({ event: pvp(pvpPackageId.toUpperCase().replace('0X', '0x')), packageIds }),
		).toEqual({ game: 'pvp-coinflip', event: 'GameResolvedEvent' });
		expect(parseGameEvent({ event: pvp(other), packageIds })).toBeNull();
		expect(
			parseSugarEvent({ event: { ...pvp(other), bcs: new Uint8Array([1]) }, packageIds }),
		).toBeNull();
	});

	it('reads the game from the event type when Sugar packages are provided', () => {
		const core = testAddress('1');
		const game = testAddress('2');
		const packageIds = [core, game];
		const limboResult = `${core}::core::BetResultEvent<${game}::limbo::Limbo>`;
		// The calling transaction chooses `module`, so it must not relabel a genuine event.
		expect(
			parseGameEvent({ event: { module: 'coinflip', eventType: limboResult }, packageIds }),
		).toEqual({
			game: 'limbo',
			event: 'BetResultEvent',
		});
		expect(parseGameEvent({ event: { module: 'coinflip', eventType: limboResult } })).toEqual({
			game: 'coinflip',
			event: 'BetResultEvent',
		});
		expect(
			parseGameEvent({
				event: { module: 'coinflip', eventType: `${core}::core::BetResultEvent<${SUI_TYPE_ARG}>` },
				packageIds,
			}),
		).toBeNull();
		expect(
			parseGameEvent({
				event: {
					module: 'coinflip',
					eventType: `${core}::other::BetResultEvent<${game}::limbo::Limbo>`,
				},
				packageIds,
			}),
		).toBeNull();
		expect(
			parseGameEvent({
				event: {
					module: 'pvp_coinflip',
					eventType: `${core}::core::GameResolvedEvent<${SUI_TYPE_ARG}>`,
				},
				packageIds,
			}),
		).toBeNull();
		expect(
			parseGameEvent({
				event: {
					module: 'wrapper',
					eventType: `${core}::pvp_coinflip::GameResolvedEvent<${SUI_TYPE_ARG}>`,
				},
				packageIds,
			}),
		).toEqual({ game: 'pvp-coinflip', event: 'GameResolvedEvent' });
	});
});

describe('parseGameEvent with real Testnet event types', () => {
	const core = '0xf391858d2a08473e8d4defcc8df89976bd7b123d3865c6b9341b237f7853dbbc';
	const coinflip = '0xb35c5f286c443752afc8ccb40125a578a4f32df35617170ccfa17fe180ab80ea';
	const eventType = `${core}::core::BetResultEvent<${coinflip}::coinflip::CoinFlip>`;

	it('reads the game from the coinflip witness with and without packageIds', () => {
		const expected = { game: 'coinflip', event: 'BetResultEvent' };
		expect(parseGameEvent({ event: { module: 'core', eventType } })).toEqual(expected);
		expect(
			parseGameEvent({ event: { module: 'core', eventType }, packageIds: [core, coinflip] }),
		).toEqual(expected);
	});

	it('rejects a witness from a package outside packageIds', () => {
		const foreign = testAddress('9');
		expect(
			parseGameEvent({
				event: {
					module: 'core',
					eventType: `${core}::core::BetResultEvent<${foreign}::coinflip::CoinFlip>`,
				},
				packageIds: [core, coinflip],
			}),
		).toBeNull();
		expect(parseGameEvent({ event: { module: 'core', eventType }, packageIds: [core] })).toBeNull();
	});
});

describe('parseSugarEvent', () => {
	it('models bet result events for every supported game', () => {
		expectTypeOf<BetResultSugarEvent['game']>().toEqualTypeOf<Game>();
		expectTypeOf<BetResultSugarEvent['event']['type']>().toEqualTypeOf<'BetResultEvent'>();
		expectTypeOf<BetResultSugarEvent['gameDetails']>().toEqualTypeOf<GameDetails<Game>>();
		expectTypeOf<GameDetails<'coinflip' | 'range'>>().toEqualTypeOf<
			GameDetails<'coinflip'> | GameDetails<'range'>
		>();
	});

	it('decodes a PvP event in one step', () => {
		const event = createEvent({
			module: 'pvp_coinflip',
			eventType: `0xb43cf6583c0c15315c7e66f173af4be79ac40c38aad1fd92ec08638ab2026202::pvp_coinflip::GameCancelledEvent<${SUI_FRAMEWORK_ADDRESS}::sui::SUI>`,
		});
		const bytes = GameCancelledEvent.serialize({
			game_id: gameId,
			creator,
			creator_is_tails: false,
			is_private: false,
			stake_per_player: 1n,
			coin_type: { name: SUI_TYPE_ARG },
		}).toBytes();

		const sugarEvent = parseSugarEvent({ event: { ...event, bcs: bytes } });

		expect(sugarEvent?.game).toBe('pvp-coinflip');
		expect(sugarEvent?.event.type).toBe('GameCancelledEvent');
		expect(sugarEvent).not.toHaveProperty('gameDetails');
		expect(sugarEvent?.event.data).toMatchObject({
			game_id: gameId,
			stake_per_player: '1',
		});
	});
});

describe('parseCoinType', () => {
	it('extracts and normalizes the first generic coin type', () => {
		expect(parseCoinType(`${pvpPackageId}::pvp_coinflip::Game<${SUI_TYPE_ARG}>`)).toBe(
			'0x0000000000000000000000000000000000000000000000000000000000000002::sui::SUI',
		);
		expect(
			parseCoinType(
				`${pvpPackageId}::pvp_coinflip::Game<0x0000000000000000000000000000000000000000000000000000000000000002::sui::SUI>`,
			),
		).toBe('0x0000000000000000000000000000000000000000000000000000000000000002::sui::SUI');
	});

	it('throws when the object type does not include a generic coin type', () => {
		expect(() => parseCoinType(`${pvpPackageId}::pvp_coinflip::Game`)).toThrow(
			'Unable to parse coin type',
		);
	});
});

describe('parseGameDetails', () => {
	it('rejects an unsupported game', () => {
		expect(() =>
			parseGameDetails({
				// @ts-expect-error -- Untyped callers can pass an unknown game.
				game: 'roulette',
				gameDetails: { contents: [] },
			}),
		).toThrow(new RangeError('Unsupported game: roulette'));
	});

	it('supports address scalar and vector detail types', () => {
		expect(
			GAME_DETAIL_BCS.address.parse(GAME_DETAIL_BCS.address.serialize(eventSender).toBytes()),
		).toBe(eventSender);
		expectTypeOf<GameDetail<'address'>>().toEqualTypeOf<string>();
		expectTypeOf<GameDetail<'vector<address>'>>().toEqualTypeOf<Array<string>>();
	});

	it('models numeric detail runtime types', () => {
		expectTypeOf<GameDetail<'u8'>>().toEqualTypeOf<number>();
		expectTypeOf<GameDetail<'u16'>>().toEqualTypeOf<number>();
		expectTypeOf<GameDetail<'u32'>>().toEqualTypeOf<number>();
		expectTypeOf<GameDetail<'u64'>>().toEqualTypeOf<bigint>();
		expectTypeOf<GameDetail<'u128'>>().toEqualTypeOf<bigint>();
	});

	it('parses known detail types and preserves unknown event keys', () => {
		expect(
			parseGameDetails({
				game: 'coinflip',
				gameDetails: gameDetails([
					{ key: 'player_bet', value: encodeString('heads') },
					{ key: 'coin_outcome', value: encodeString('tails') },
					{ key: 'custom_label', value: encodeString('vip') },
				]),
			}),
		).toEqual({
			player_bet: 'heads',
			coin_outcome: 'tails',
			custom_label: 'vip',
		});
	});

	it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'prototype'])(
		'preserves %s as an own string detail without inheriting a prototype',
		(key) => {
			const details: Record<string, unknown> = parseGameDetails({
				game: 'coinflip',
				gameDetails: gameDetails([
					{ key: 'player_bet', value: encodeString('heads') },
					{ key, value: encodeString('custom value') },
				]),
			});

			expect(details['player_bet']).toBe('heads');
			expect(Object.getPrototypeOf(details)).toBeNull();
			expect(Object.hasOwn(details, key)).toBe(true);
			expect(details[key]).toBe('custom value');
			const serialized: unknown = JSON.parse(JSON.stringify(details));
			expect(serialized).toHaveProperty(key, 'custom value');
		},
	);

	it('decodes numeric, boolean, float, and raw UTF-8 values', () => {
		const rangeDetails = parseGameDetails({
			game: 'range',
			gameDetails: gameDetails([
				{ key: 'roll_value', value: writeU64(42n) },
				{ key: 'win', value: [1] },
				{ key: 'range_mode', value: [2] },
				{ key: 'payout_multiplier', value: encodeFloat(2.5) },
				{ key: 'actual_rtp', value: encodeFloat(0.97) },
			]),
		});

		expect(rangeDetails).toMatchObject({
			roll_value: 42n,
			win: true,
			range_mode: 2,
			payout_multiplier: 2.5,
		});
		expect(rangeDetails.actual_rtp).toBeCloseTo(0.97);
		expect(
			parseGameDetails({
				game: 'pvp-coinflip',
				gameDetails: gameDetails([{ key: 'pvp_result', value: [108, 111, 115, 115] }]),
			}),
		).toEqual({ pvp_result: 'loss' });
	});

	it('decodes soccer-specific u8 and u16 detail values', () => {
		expect(
			parseGameDetails({
				game: 'soccer',
				gameDetails: gameDetails([
					{ key: 'soccer_config', value: [9] },
					{ key: 'country_id', value: [250, 0] },
					{ key: 'shot_zone_id', value: [4] },
					{ key: 'is_goal', value: [1] },
				]),
			}),
		).toEqual({
			soccer_config: 9,
			country_id: 250,
			shot_zone_id: 4,
			is_goal: true,
		});
	});

	it('decodes Keno board and draw detail values', () => {
		expect(
			parseGameDetails({
				game: 'keno',
				gameDetails: gameDetails([
					{ key: 'board_size', value: [40] },
					{ key: 'draw_count', value: [10] },
					{ key: 'picks', value: [5, 1, 2, 3, 4, 5] },
					{ key: 'drawn_numbers', value: [10, 6, 36, 1, 25, 22, 37, 4, 30, 33, 40] },
					{ key: 'hit_count', value: [2] },
					{ key: 'actual_rtp', value: encodeFloat(0.97) },
				]),
			}),
		).toEqual({
			board_size: 40,
			draw_count: 10,
			picks: [1, 2, 3, 4, 5],
			drawn_numbers: [6, 36, 1, 25, 22, 37, 4, 30, 33, 40],
			hit_count: 2,
			actual_rtp: 0.97,
		});
	});

	it('rejects malformed Keno vector detail values', () => {
		expect(() =>
			parseGameDetails({
				game: 'keno',
				gameDetails: gameDetails([{ key: 'picks', value: [1, 2, 3, 4, 5] }]),
			}),
		).toThrow('Invalid BCS vector<u8> game detail value.');
	});

	it('rejects scalar detail values with trailing bytes', () => {
		expect(() =>
			parseGameDetails({
				game: 'soccer',
				gameDetails: gameDetails([{ key: 'soccer_config', value: [1, 2] }]),
			}),
		).toThrow('Invalid BCS u8 game detail value.');
	});

	it('decodes string details with unread BCS bytes as raw UTF-8', () => {
		expect(
			parseGameDetails({
				game: 'coinflip',
				gameDetails: gameDetails([
					{ key: 'player_bet', value: [1, 65, 66] },
					{ key: 'coin_outcome', value: encodeString('AB') },
				]),
			}),
		).toEqual({ player_bet: '\u0001AB', coin_outcome: 'AB' });
	});

	it('narrows parsed detail keys and value types by game id', () => {
		const details = parseGameDetails({
			game: 'coinflip',
			gameDetails: gameDetails([
				{ key: 'player_bet', value: encodeString('heads') },
				{ key: 'coin_outcome', value: encodeString('tails') },
			]),
		});

		expectTypeOf(details).toEqualTypeOf<{
			player_bet: string;
			coin_outcome: string;
		}>();
	});
});

describe('parseBetResultGame', () => {
	const corePackage = testAddress('e');
	const gamePackage = testAddress('f');

	it.each(Object.entries(GAME_WITNESSES))(
		'reads %s from its witness type argument',
		(game, witness) => {
			expect(
				parseBetResultGame(`${corePackage}::core::BetResultEvent<${gamePackage}::${witness}>`),
			).toEqual({ game, packageId: gamePackage });
		},
	);

	it('reads PvP Coinflip from its witness module', () => {
		const eventType = `${corePackage}::core::BetResultEvent<${gamePackage}::pvp_coinflip::PvpCoinflip>`;

		expect(parseBetResultGame(eventType)).toEqual({
			game: 'pvp-coinflip',
			packageId: gamePackage,
		});
		expect(
			parseGameEvent({
				event: createEvent({ module: 'pvp_coinflip', eventType }),
				packageIds: [corePackage, gamePackage],
			}),
		).toEqual({ game: 'pvp-coinflip', event: 'BetResultEvent' });
	});

	it('normalizes the game package ID', () => {
		expect(parseBetResultGame('0x1::core::BetResultEvent<0x2::coinflip::CoinFlip>')).toEqual({
			game: 'coinflip',
			packageId: normalizeSuiAddress('0x2'),
		});
	});

	it.each([
		['an invalid type', 'not a type'],
		['another event', `${corePackage}::core::OtherEvent<${gamePackage}::coinflip::CoinFlip>`],
		[
			'a non-game witness',
			`${corePackage}::core::BetResultEvent<${MOVE_STDLIB_ADDRESS}::vector::Vector>`,
		],
		[
			'a game witness after another type argument',
			`${corePackage}::core::BetResultEvent<u64, ${gamePackage}::coinflip::CoinFlip>`,
		],
	])('returns null for %s', (_case, eventType) => {
		expect(parseBetResultGame(eventType)).toBeNull();
	});
});
