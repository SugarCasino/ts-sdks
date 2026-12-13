// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type {
	ClientCache,
	ClientWithCoreApi,
	SuiClientRegistration,
	SuiClientTypes,
} from '@mysten/sui/client';
import type { BuildTransactionOptions, Transaction } from '@mysten/sui/transactions';
import { normalizeStructTag, toBase64 } from '@mysten/sui/utils';
import { GAME_SETTINGS } from './configs/games.js';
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
import { Coin } from './contracts/sui/coin.js';
import {
	findPlaySession,
	isAddressAliased,
	listPlaySessionAllowances,
	listPvPCoinflipGameObjects,
	optionalOptions,
	parsePvPCoinflipGames,
	type PvPCoinflipGameWithCoinType,
	readCache,
	readGameParameters,
	resolvePartnerAddress,
	resolvePlaySessionConfig,
	resolveSugarConfig,
} from './helpers/index.js';
import {
	buildCancelPvPCoinflipTransaction,
	buildClaimOwnSweetHouseRedeemRequestAfterDelayTransaction,
	buildClaimReferralCommissionTransaction,
	buildClaimReferralLevelUpUsdRewardsTransaction,
	buildCreatePvPCoinflipTransaction,
	buildDepositSweetHouseTransaction,
	buildEndPlaySessionTransaction,
	buildJoinPvPCoinflipTransaction,
	buildMintNftV1Transaction,
	buildOpenPlaySessionTransaction,
	buildPausePlaySessionTransaction,
	buildRedeemSweetHouseRequestTransaction,
	buildResumePlaySessionTransaction,
	buildRevokePlaySessionTransaction,
	buildStandardGameBet,
} from './transactions/index.js';
import type {
	ClaimOwnSweetHouseRedeemRequestAfterDelayOptions,
	ClaimReferralCommissionOptions,
	ClaimReferralLevelUpUsdRewardsOptions,
	CreateGameBetOptions,
	DepositSweetHouseOptions,
	EndPlaySessionOptions,
	FoundPlaySession,
	Game,
	GameParameters,
	GetGameParametersOptions,
	MintNftV1Options,
	OpenPlaySessionOptions,
	PausePlaySessionOptions,
	PlaySessionAllowance,
	PvPCoinflipGameOptions,
	RedeemSweetHouseRequestOptions,
	ResumePlaySessionOptions,
	RevokePlaySessionOptions,
	SugarConfig,
	SugarExtensionOptions,
	WithSignal,
	WithThrowOnError,
} from './types/index.js';
import { SUPPORTED_SUI_NETWORKS } from './types/network.type.js';
import { DEFAULT_CACHE_TTL_MS, DEFAULT_QUERY_LIMIT } from './utils/index.js';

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
		const load = () =>
			readGameParameters({
				client: this.#client,
				sweetHouseObjectId,
				game,
				settingsKeyType: gameSettingsKeyType,
				coinType,
				// Only uncached reads belong to a single caller.
				signal: this.#cacheTtl <= 0 ? signal : undefined,
			});

		return readCache({
			cache: this.#cache,
			key: cacheKey,
			load,
			options: {
				ignoreCache: options.ignoreCache,
				ttlMs: this.#cacheTtl,
			},
			signal,
		});
	}

	async #getPvPCoinflipRegistryId(signal?: AbortSignal): Promise<string> {
		const { sweetHouse: sweetHouseObjectId } = this.#config.objectIds;
		const pvpCoinflipRegistryKeyType = PvpCoinflipRegistryKey.typeTag(
			optionalOptions({ package: this.#config.packageIds.pvpCoinflip }),
		);

		return readCache({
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
			signal,
		});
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
	): Promise<Array<PvPCoinflipGameWithCoinType>> {
		return (await this.getPvPCoinflipGamesPage(options)).games;
	}

	/** Reads one registry page and preserves its continuation even when every game is skipped. */
	async getPvPCoinflipGamesPage(
		options?: WithThrowOnError<Omit<SuiClientTypes.ListDynamicFieldsOptions, 'parentId'>>,
	): Promise<{
		games: Array<PvPCoinflipGameWithCoinType>;
		cursor: string | null;
		hasNextPage: boolean;
	}> {
		const { throwOnError = false, limit = DEFAULT_QUERY_LIMIT, ...listOptions } = options ?? {};
		const { objects, cursor, hasNextPage } = await listPvPCoinflipGameObjects(this.#client, {
			...listOptions,
			limit,
			parentId: await this.#getPvPCoinflipRegistryId(listOptions.signal),
		});

		return { games: parsePvPCoinflipGames(objects, throwOnError), cursor, hasNextPage };
	}

	/**
	 * Lists the owner's play session allowances, live or paused, through the `AllowanceCap` objects
	 * the owner holds. Use it to find the allowances to revoke before opening a new session.
	 *
	 * @param options Owner address and optional abort signal.
	 * @returns Allowances bound to the configured play session package, with their cap, session key,
	 *   stake limit, amount staked and expiry.
	 */
	async getPlaySessionAllowances({
		owner,
		signal,
	}: WithSignal<{ owner: string }>): Promise<Array<PlaySessionAllowance>> {
		const { appType } = resolvePlaySessionConfig(this.#config);
		return listPlaySessionAllowances(this.#client, { owner, appType, signal });
	}

	/**
	 * Finds the owner's live or paused session for a session key, from the allowances the owner
	 * holds: no digest or stored state needed, right after `tx.playSession.open` is executed or after
	 * a page reload.
	 *
	 * @param options Owner address, session key address and optional abort signal.
	 * @returns The terms id, the session's allowances with their status, and their expiry, or null
	 *   when the session was revoked. An expired session is still returned: `revoke` closes it.
	 */
	async getPlaySession({
		owner,
		session,
		signal,
	}: WithSignal<{ owner: string; session: string }>): Promise<FoundPlaySession | null> {
		const { appType, termsType } = resolvePlaySessionConfig(this.#config);
		return findPlaySession(this.#client, { owner, session, appType, termsType, signal });
	}

	/**
	 * Tells whether another key may sign for a session key's address. Check it before
	 * `tx.playSession.resume`: whoever once held the key could have added an alias, and would share
	 * the session again.
	 *
	 * @param options Session key address and optional abort signal.
	 * @returns `true` when the address has an alias. Close that session and open one with a new key.
	 */
	async isPlaySessionAddressAliased({
		session,
		signal,
	}: WithSignal<{ session: string }>): Promise<boolean> {
		return isAddressAliased(this.#client, { address: session, signal });
	}

	async #getSimulatedReferralClaimAmount(buildTransaction: () => Transaction): Promise<bigint> {
		const result = await this.#client.core.simulateTransaction({
			transaction: buildTransaction(),
			include: { commandResults: true },
		});
		// A claim abort, such as no referrer or balance, is reported here; build and provider errors reject.
		if (result.$kind === 'FailedTransaction') {
			return 0n;
		}
		const claimCoinBcs = result.commandResults?.[0]?.returnValues?.[0]?.bcs;
		return claimCoinBcs ? BigInt(Coin.parse(claimCoinBcs).balance.value) : 0n;
	}

	/** Transaction builders for Sugar games and referrals. */
	tx = {
		/**
		 * Creates a standard game transaction for the provided game.
		 *
		 * @param options Supported standard game with transaction builder options.
		 * @returns Prepared transaction for the selected game.
		 */
		createGameBet: (options: CreateGameBetOptions): Transaction =>
			buildStandardGameBet({ ...options, config: this.#config, partner: this.#partner }),
		/** PvP Coinflip transaction builders, grouped by game action. */
		pvpCoinflip: {
			createGame: (options: PvPCoinflipGameOptions<'create'>): Transaction => {
				return buildCreatePvPCoinflipTransaction({
					...options,
					config: this.#config,
					partner: this.#partner,
				});
			},
			joinGame: (options: PvPCoinflipGameOptions<'join'>): Transaction => {
				return buildJoinPvPCoinflipTransaction({
					...options,
					client: this.#client,
					config: this.#config,
					partner: this.#partner,
				});
			},
			cancelGame: (options: PvPCoinflipGameOptions<'cancel'>): Transaction => {
				return buildCancelPvPCoinflipTransaction({
					...options,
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
		/**
		 * Play session transaction builders. The owner's wallet signs `open` once; then a session key
		 * signs bets through `createGameBet({ ..., session })` without a wallet prompt, and `end` to
		 * pause. The owner signs `pause`, `resume` and `revoke`. Requires `packageIds.playSession` and
		 * `objectIds.playSessionRegistry` in the config.
		 */
		playSession: {
			/**
			 * Owner: revokes earlier sessions, opens this one and authorizes each coin, in one
			 * transaction.
			 */
			open: (options: OpenPlaySessionOptions): Transaction => {
				return buildOpenPlaySessionTransaction({
					...options,
					client: this.#client,
					config: this.#config,
					partner: this.#partner,
				});
			},
			/**
			 * Session key: pauses its allowances and sends its SUI back to the owner with `refund`. The
			 * owner resumes them with `resume`, or deletes them with `revoke`.
			 */
			end: (options: EndPlaySessionOptions): Transaction => {
				return buildEndPlaySessionTransaction({
					...options,
					client: this.#client,
					config: this.#config,
				});
			},
			/**
			 * Owner: deletes allowances, which ends their sessions at once. The SUI left on their session
			 * keys stays there: only a session key can send it back, with `end`.
			 */
			revoke: (options: RevokePlaySessionOptions): Transaction => {
				return buildRevokePlaySessionTransaction(options);
			},
			/** Owner: pauses the session from the wallet, as `end` does from the session key. */
			pause: (options: PausePlaySessionOptions): Transaction => {
				return buildPausePlaySessionTransaction({ ...options, config: this.#config });
			},
			/**
			 * Owner: gives the session key back its paused allowances. `play_session` refuses an expired
			 * or used-up allowance.
			 */
			resume: (options: ResumePlaySessionOptions): Transaction => {
				return buildResumePlaySessionTransaction({ ...options, config: this.#config });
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
