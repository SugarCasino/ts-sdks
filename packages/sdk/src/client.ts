// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { InferBcsType } from '@mysten/bcs';
import type {
	ClientCache,
	ClientWithCoreApi,
	SuiClientRegistration,
	SuiClientTypes,
} from '@mysten/sui/client';
import type { BuildTransactionOptions, Transaction } from '@mysten/sui/transactions';
import { normalizeStructTag, toBase64 } from '@mysten/sui/utils';
import { CoinStruct } from './bcs/index.js';
import { BetResultEvent } from './contracts/core/core.js';
import { RedeemRequestCreatedEvent } from './contracts/core/sweethouse.js';
import { Nft as NftV1, Factory as NftV1Factory } from './contracts/nft-v1/nft.js';
import {
	Game as PvPCoinflipGame,
	GameCancelledEvent as PvPCoinflipGameCancelledEvent,
	GameCreatedEvent as PvPCoinflipGameCreatedEvent,
	GameResolvedEvent as PvPCoinflipGameResolvedEvent,
	PvpCoinflipRegistryKey,
} from './contracts/pvp-coinflip/pvp_coinflip.js';
import {
	ReferrerClaimCommissionBalanceEvent,
	ReferrerClaimLevelUpUsdRewardsEvent,
} from './contracts/referral/referral.js';
import { TypeName } from './contracts/stdlib/type_name.js';
import {
	DEFAULT_CACHE_TTL_MS,
	normalizeGameParameterValues,
	parseGameParameters,
	readCache,
	resolvePartnerAddress,
	resolveSugarConfig,
} from './helpers/index.js';
import { optionalOptions } from './helpers/options.js';
import {
	buildClaimOwnSweetHouseRedeemRequestAfterDelayTransaction,
	buildClaimReferralCommissionTransaction,
	buildClaimReferralLevelUpUsdRewardsTransaction,
	buildCoinflipTransaction,
	buildDepositSweetHouseTransaction,
	buildKenoTransaction,
	buildLimboTransaction,
	buildMintNftV1Transaction,
	buildPlinkoTransaction,
	buildPvPCoinflipTransaction,
	buildRangeTransaction,
	buildRedeemSweetHouseRequestTransaction,
	buildSoccerTransaction,
	buildWheelTransaction,
} from './transactions/index.js';
import { GAME_SETTINGS } from './types/game-settings.type.js';
import type {
	ClaimOwnSweetHouseRedeemRequestAfterDelayOptions,
	ClaimReferralCommissionOptions,
	ClaimReferralLevelUpUsdRewardsOptions,
	CreateGameBetOptions,
	DepositSweetHouseOptions,
	Game,
	GameParameters,
	GetGameParametersOptions,
	MintNftV1Options,
	PvPCoinflipGameOptions,
	RedeemSweetHouseRequestOptions,
	SugarConfig,
	SugarExtensionOptions,
	WithThrowOnError,
} from './types/index.js';
import { SUPPORTED_SUI_NETWORKS } from './types/network.type.js';
import { DEFAULT_QUERY_LIMIT, parseCoinType } from './utils/index.js';

export function sugar<const Name extends string = 'sugar'>(
	options?: SugarExtensionOptions<Name>,
): SuiClientRegistration<ClientWithCoreApi, Name, SugarClient>;
export function sugar({
	name = 'sugar',
	...options
}: SugarExtensionOptions<string> = {}): SuiClientRegistration<
	ClientWithCoreApi,
	string,
	SugarClient
> {
	return {
		name,
		register: (client: ClientWithCoreApi): SugarClient => {
			return new SugarClient({
				...options,
				client,
				name,
			});
		},
	};
}

export class SugarClient {
	#client: ClientWithCoreApi;

	#config: SugarConfig;

	#partner: string | undefined;

	#cache: ClientCache;
	#cacheTtl: number;

	constructor({
		client,
		name,
		...options
	}: Omit<SugarExtensionOptions, 'name'> & {
		client: ClientWithCoreApi;
		name: string;
	}) {
		const network = SUPPORTED_SUI_NETWORKS.find((supported) => supported === client.network);
		if (!network) {
			throw new RangeError(`Unsupported network: ${client.network}`);
		}

		this.#client = client;
		this.#partner = resolvePartnerAddress(options.partner);
		this.#cache = client.cache.scope(`@sugarcasino/sdk:${name}`);
		this.#cacheTtl = options.cacheTtl ?? DEFAULT_CACHE_TTL_MS;

		this.#config = resolveSugarConfig({ ...options, network });
	}

	/**
	 * Returns the resolved SDK configuration for the connected network.
	 *
	 * This is primarily useful for debugging or inspecting which package ids, object ids, supported
	 * coin metadata, and price info object ids the SDK resolved for the current client network.
	 *
	 * @returns An independent snapshot of the network-resolved Sugar configuration.
	 */
	getConfig(): SugarConfig {
		const snapshot = structuredClone(this.#config);
		Object.setPrototypeOf(snapshot.coins, null);
		return snapshot;
	}

	/**
	 * Clears all cached data for this Sugar client extension instance.
	 *
	 * Use this to force subsequent SDK reads to fetch fresh on-chain data, including cached game
	 * parameters and PvP Coinflip registry lookups.
	 */
	reset(): void {
		this.#cache.clear();
	}

	/**
	 * Builds a transaction with the configured Sui client and encodes the resulting BCS bytes as
	 * base64.
	 *
	 * Use this when an external wallet, API, or transport expects the built transaction payload as a
	 * base64 string instead of raw bytes. The SDK always injects the configured Sui client, so
	 * `options` accepts the standard transaction build options except for `client`.
	 *
	 * @param options Transaction to build and optional build options forwarded to
	 *   `transaction.build()`, excluding `client`.
	 * @returns Base64-encoded transaction bytes ready to send over the wire.
	 */
	async serializeTransactionToBase64({
		transaction,
		...options
	}: Omit<BuildTransactionOptions, 'client'> & {
		transaction: Transaction;
	}): Promise<string> {
		const bytes = await transaction.build({ ...options, client: this.#client });
		return toBase64(bytes);
	}

	/**
	 * Reads on-chain game parameters for the requested game.
	 *
	 * The SDK first reads the selected game's settings object from SweetHouse, then reads that game's
	 * coin-specific `Parameters<T>` object. Results are cached according to the extension `cacheTtl`
	 * option. Pass `ignoreCache: true` to refresh the on-chain read and replace the cached value. A
	 * caller can abort its wait while other callers continue to share the pending read. Generated
	 * Move float fields are decoded into JavaScript numbers, including floats nested in game
	 * configs.
	 *
	 * @param options Game id, required coin type, plus optional cache override and abort signal.
	 * @returns Parsed game parameters typed for the requested game.
	 */
	async getGameParameters<TGame extends Game>({
		game,
		...options
	}: GetGameParametersOptions<TGame>): Promise<GameParameters<TGame>> {
		const { sweetHouse: sweetHouseObjectId } = this.#config.objectIds;
		const gameDefinition = GAME_SETTINGS[game];
		const gameSettingsKeyType = gameDefinition.settingsKey.typeTag(
			optionalOptions({ package: this.#config.packageIds[gameDefinition.packageId] }),
		);
		const coinType = normalizeStructTag(options.coinType);

		const cacheKey: [string, ...Array<string>] = [
			'getGameParameters',
			sweetHouseObjectId,
			gameSettingsKeyType,
			coinType,
		];
		const { signal } = options;
		signal?.throwIfAborted();
		// Only uncached reads belong to a single caller.
		const requestOptions = optionalOptions({ signal: this.#cacheTtl <= 0 ? signal : undefined });
		const load = async () => {
			const {
				object: { objectId },
			} = await this.#client.core.getDynamicObjectField({
				parentId: sweetHouseObjectId,
				name: {
					type: gameSettingsKeyType,
					bcs: gameDefinition.settingsKey.serialize({ dummy_field: false }).toBytes(),
				},
				...requestOptions,
			});

			const { object } = await this.#client.core.getDynamicObjectField({
				parentId: objectId,
				name: {
					type: TypeName.name,
					bcs: TypeName.serialize({
						name: coinType.replace(/^0x/u, ''),
					}).toBytes(),
				},
				include: { content: true },
				...requestOptions,
			});

			if (object?.content == null) {
				throw new Error(`Missing parameters object content for ${game} and coin type ${coinType}`);
			}

			return normalizeGameParameterValues(parseGameParameters(game, object.content));
		};

		const result = readCache({
			cache: this.#cache,
			key: cacheKey,
			load,
			options: {
				ignoreCache: options.ignoreCache,
				ttlMs: this.#cacheTtl,
			},
		});
		return waitForRead(result, signal);
	}

	async #getPvPCoinflipRegistryId(signal?: AbortSignal): Promise<string> {
		const { sweetHouse: sweetHouseObjectId } = this.#config.objectIds;
		const pvpCoinflipRegistryKeyType = PvpCoinflipRegistryKey.typeTag(
			optionalOptions({ package: this.#config.packageIds.pvpCoinflip }),
		);

		signal?.throwIfAborted();
		const result = readCache({
			cache: this.#cache,
			key: ['pvpCoinflipRegistryId', sweetHouseObjectId, pvpCoinflipRegistryKeyType],
			options: { ttlMs: Number.POSITIVE_INFINITY },
			load: async () => {
				const { object } = await this.#client.core.getDynamicObjectField({
					parentId: sweetHouseObjectId,
					name: {
						type: pvpCoinflipRegistryKeyType,
						bcs: PvpCoinflipRegistryKey.serialize({ dummy_field: false }).toBytes(),
					},
				});

				return object.objectId;
			},
		});
		return waitForRead(result, signal);
	}

	/**
	 * Lists unresolved PvP Coinflip games from the resolved registry and resolves each entry into
	 * parsed on-chain game state.
	 *
	 * This reads the game data from the PvP Coinflip registry's dynamic fields. If the node cannot
	 * return the field values, it reads the referenced objects in bulk. Registry membership is the
	 * unresolved-state signal: when a game is joined and resolved, the Move flow removes it from the
	 * registry and deletes the live `Game` object. Use this when a product needs the current set of
	 * open PvP Coinflip matches for browsing or lobby views.
	 *
	 * @param options Optional dynamic field pagination forwarded to `listDynamicFields()`. Supported
	 *   options include `limit`, `cursor`, and `signal`. The signal cancels this caller’s wait for
	 *   the shared registry ID and follows its page and object requests. Pass `throwOnError: true` to
	 *   fail the whole lookup when any referenced game object cannot be fetched or parsed. By
	 *   default, failed per-object lookups are skipped and only successfully parsed unresolved games
	 *   are returned.
	 * @returns Parsed unresolved PvP Coinflip game objects for the requested registry page. When
	 *   `throwOnError` is `false`, entries that fail object fetch or parse are omitted from the
	 *   returned array.
	 */
	async getPvPCoinflipGames(
		options?: WithThrowOnError<Omit<SuiClientTypes.ListDynamicFieldsOptions, 'parentId'>>,
	): Promise<Array<InferBcsType<typeof PvPCoinflipGame> & { coin_type: string }>> {
		return (await this.getPvPCoinflipGamesPage(options)).games;
	}

	/** Reads one registry page and preserves its continuation even when every game is skipped. */
	async getPvPCoinflipGamesPage(
		options?: WithThrowOnError<Omit<SuiClientTypes.ListDynamicFieldsOptions, 'parentId'>>,
	): Promise<{
		games: Array<InferBcsType<typeof PvPCoinflipGame> & { coin_type: string }>;
		cursor: string | null;
		hasNextPage: boolean;
	}> {
		const { throwOnError = false, limit = DEFAULT_QUERY_LIMIT, ...listOptions } = options ?? {};
		const { objects, cursor, hasNextPage } = await this.#listPvPCoinflipGameContents({
			...listOptions,
			limit,
			parentId: await this.#getPvPCoinflipRegistryId(listOptions.signal),
		});

		const games = objects.flatMap((object) => {
			try {
				if (object instanceof Error) {
					throw object;
				}

				if (object.content == null) {
					throw new Error('Unable to resolve PvP Coinflip game from retrieved object');
				}

				return [
					{
						...PvPCoinflipGame.parse(object.content),
						coin_type: parseCoinType(object.type),
					},
				];
			} catch (error) {
				if (throwOnError) {
					throw error instanceof Error ? error : new Error(String(error));
				}
				return [];
			}
		});
		return { games, cursor, hasNextPage };
	}

	async #listPvPCoinflipGameContents(options: SuiClientTypes.ListDynamicFieldsOptions) {
		try {
			const { dynamicFields, cursor, hasNextPage } = await this.#client.core.listDynamicFields({
				...options,
				include: { value: true },
			});
			const objects = dynamicFields.flatMap((field) =>
				field.$kind === 'DynamicObject'
					? [{ content: field.value.bcs, type: field.value.type }]
					: [],
			);
			return { objects, cursor, hasNextPage };
		} catch {
			// A single missing value can reject the SDK's entire page.
			options.signal?.throwIfAborted();
		}

		const { dynamicFields, cursor, hasNextPage } = await this.#client.core.listDynamicFields({
			...options,
			include: { value: false },
		});
		const objectIds = dynamicFields.flatMap(({ childId }) => (childId == null ? [] : [childId]));
		if (objectIds.length === 0) {
			return { objects: [], cursor, hasNextPage };
		}

		const { objects } = await this.#client.core.getObjects({
			objectIds,
			...optionalOptions({ signal: options.signal }),
			include: { content: true },
		});
		return { objects, cursor, hasNextPage };
	}

	async #getSimulatedCommandReturnValue({
		transaction,
		commandIndex = 0,
		returnValueIndex = 0,
	}: {
		transaction: Transaction;
		commandIndex?: number;
		returnValueIndex?: number;
	}): Promise<SuiClientTypes.CommandOutput['bcs']> {
		const result = await this.#client.core.simulateTransaction({
			transaction,
			include: { commandResults: true },
		});

		if (result.$kind === 'FailedTransaction') {
			throw new Error('Transaction simulation failed.');
		}

		const returnValue =
			result.commandResults?.[commandIndex]?.returnValues?.[returnValueIndex]?.bcs;
		if (!returnValue) {
			throw new Error(
				`Transaction simulation did not return a value at command ${commandIndex}, return value ${returnValueIndex}.`,
			);
		}

		return returnValue;
	}

	async #getSimulatedReferralClaimAmount(buildTransaction: () => Transaction): Promise<bigint> {
		try {
			const claimCoinBcs = await this.#getSimulatedCommandReturnValue({
				transaction: buildTransaction(),
			});
			return BigInt(CoinStruct.parse(claimCoinBcs).balance);
		} catch {
			return 0n;
		}
	}

	/** Transaction builders for Sugar games and referrals. */
	tx = {
		/**
		 * Creates a standard game transaction for the provided game.
		 *
		 * @param options Supported standard game with transaction builder options.
		 * @returns Prepared transaction for the selected game.
		 */
		createGameBet: (options: CreateGameBetOptions): Transaction => {
			switch (options.game) {
				case 'coinflip':
					return buildCoinflipTransaction({
						...options,
						config: this.#config,
						partner: this.#partner,
					});
				case 'keno':
					return buildKenoTransaction({
						...options,
						config: this.#config,
						partner: this.#partner,
					});
				case 'limbo':
					return buildLimboTransaction({
						...options,
						config: this.#config,
						partner: this.#partner,
					});
				case 'plinko':
					return buildPlinkoTransaction({
						...options,
						config: this.#config,
						partner: this.#partner,
					});
				case 'range':
					return buildRangeTransaction({
						...options,
						config: this.#config,
						partner: this.#partner,
					});
				case 'soccer':
					return buildSoccerTransaction({
						...options,
						config: this.#config,
						partner: this.#partner,
					});
				case 'wheel':
					return buildWheelTransaction({
						...options,
						config: this.#config,
						partner: this.#partner,
					});
				default:
					throw new RangeError(`Unsupported game: ${(options as { game?: string })?.game}`);
			}
		},
		/** PvP Coinflip transaction builders, grouped by game action. */
		pvpCoinflip: {
			createGame: (options: PvPCoinflipGameOptions<'create'>): Transaction => {
				return buildPvPCoinflipTransaction({
					...options,
					action: 'create',
					config: this.#config,
					partner: this.#partner,
				});
			},
			joinGame: (options: PvPCoinflipGameOptions<'join'>): Transaction => {
				return buildPvPCoinflipTransaction({
					...options,
					action: 'join',
					client: this.#client,
					config: this.#config,
					partner: this.#partner,
				});
			},
			cancelGame: (options: PvPCoinflipGameOptions<'cancel'>): Transaction => {
				return buildPvPCoinflipTransaction({
					...options,
					action: 'cancel',
					config: this.#config,
				});
			},
		},
		/** Referral transaction builders. Each transaction returns its claimed coin to `owner`. */
		referral: {
			claimCommission: (options: ClaimReferralCommissionOptions): Transaction => {
				return buildClaimReferralCommissionTransaction({
					...options,
					config: this.#config,
				});
			},
			claimLevelUpUsdRewards: (options: ClaimReferralLevelUpUsdRewardsOptions): Transaction => {
				return buildClaimReferralLevelUpUsdRewardsTransaction({
					...options,
					config: this.#config,
				});
			},
		},
		nftV1: {
			mint: (options: MintNftV1Options): Transaction => {
				return buildMintNftV1Transaction({
					...options,
					client: this.#client,
					config: this.#config,
				});
			},
		},
		/** SweetHouse public pool transaction builders. */
		sweetHouse: {
			deposit: (options: DepositSweetHouseOptions): Transaction => {
				return buildDepositSweetHouseTransaction({
					...options,
					config: this.#config,
				});
			},
			redeemRequest: (options: RedeemSweetHouseRequestOptions): Transaction => {
				return buildRedeemSweetHouseRequestTransaction({
					...options,
					config: this.#config,
				});
			},
			claimOwnRedeemRequestAfterDelay: (
				options: ClaimOwnSweetHouseRedeemRequestAfterDelayOptions,
			): Transaction => {
				return buildClaimOwnSweetHouseRedeemRequestAfterDelayTransaction({
					...options,
					config: this.#config,
				});
			},
		},
	};

	/** Read-only referral claim amounts produced by simulating the real claim transaction. */
	view = {
		referral: {
			getCommission: async ({
				owner,
				coinType,
			}: Omit<ClaimReferralCommissionOptions, 'gasBudget'>): Promise<bigint> => {
				return this.#getSimulatedReferralClaimAmount(() =>
					this.tx.referral.claimCommission({ owner, coinType }),
				);
			},
			getLevelUpUsdRewards: async ({
				owner,
			}: Omit<ClaimReferralLevelUpUsdRewardsOptions, 'gasBudget'>): Promise<bigint> => {
				return this.#getSimulatedReferralClaimAmount(() =>
					this.tx.referral.claimLevelUpUsdRewards({ owner }),
				);
			},
		},
	};

	/**
	 * BCS struct constructors for decoding on-chain objects and events related to Sugar games.
	 *
	 * These can be used to parse the `content` field of on-chain objects and events into structured
	 * data with the expected types. For example, use
	 * `client.sugar.bcs.PvPCoinflipGame.parse(object.content)` to decode a PvP coinflip game object.
	 *
	 * Note that these constructors are not meant for encoding transaction arguments, as the SDK's
	 * transaction builders handle argument serialization internally. Use these primarily for decoding
	 * and parsing on-chain data.
	 */
	bcs = {
		// Objects
		/** Shared factory containing Sugar NFT V1 specifications. */
		NftV1Factory,
		/** Minted Sugar NFT V1 owned directly by an address. */
		NftV1,
		/** Object representing the state of a PvP Coinflip game, as stored on-chain. */
		PvPCoinflipGame,
		// Events
		/**
		 * Event emitted at the end of a standard game (e.g., Coinflip, Limbo), containing the result
		 * and payout information.
		 */
		BetResultEvent,
		/**
		 * Event emitted when a PvP Coinflip game is created, containing the game configuration and
		 * initial state.
		 */
		PvPCoinflipGameCreatedEvent,
		/** Event emitted when a PvP Coinflip game is resolved, containing the final outcome. */
		PvPCoinflipGameResolvedEvent,
		/** Event emitted when a PvP Coinflip game is cancelled. */
		PvPCoinflipGameCancelledEvent,
		/** Event emitted when a referrer claims commission for a wager coin. */
		ReferrerClaimCommissionBalanceEvent,
		/** Event emitted when a referrer claims a USD-denominated level-up reward. */
		ReferrerClaimLevelUpUsdRewardsEvent,
		/** Event emitted when a SweetHouse redemption request is created. */
		RedeemRequestCreatedEvent,
	};
}

async function waitForRead<T>(result: T | Promise<T>, signal?: AbortSignal): Promise<T> {
	if (signal == null || !(result instanceof Promise)) {
		return result;
	}

	const aborted = Promise.withResolvers<never>();
	const onAbort = () => {
		aborted.reject(signal.reason);
	};
	signal.addEventListener('abort', onAbort, { once: true });
	try {
		if (signal.aborted) {
			onAbort();
		}
		return await Promise.race([result, aborted.promise]);
	} finally {
		signal.removeEventListener('abort', onAbort);
	}
}
