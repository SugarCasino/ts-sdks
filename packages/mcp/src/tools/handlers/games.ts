// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import {
	COIN_SIDES,
	type CreateGameBetOptions,
	type Game,
	type PvPCoinflipAction,
	type StandardGame,
} from '@sugarcasino/sdk/games';
import { coinMetadataForAmount, resolveCoinMetadata } from '../../runtime/coins.js';
import {
	createSugarClient,
	getSugarPackageId,
	resolveDefaultCoinType,
	type SugarClientBundle,
	type TransactionSummaryContext,
} from '../../runtime/index.js';
import {
	BASE_UNIT_AMOUNT_PATTERN,
	formatBaseUnitAmount,
	toBaseUnits,
	toCurrencyAmountText,
} from '../../utils/index.js';
import {
	requireChoice,
	requireNumber,
	requireNumberArray,
	requireString,
	toPositiveInteger,
} from '../../utils/validation.js';
import { resolveTransactionOwner } from '../../wallet/owner.js';
import { resolvePlaySessionBet } from '../../wallet/play-session.js';
import { GAME_LABELS } from '../names.js';
import {
	COINFLIP_REQUIRED_FIELDS,
	type CoinflipInput,
	CONFIG_ID_REQUIRED_FIELDS,
	type ConfigIdInput,
	KENO_REQUIRED_FIELDS,
	type KenoInput,
	LIMBO_REQUIRED_FIELDS,
	type LimboInput,
	PVP_COINFLIP_CREATE_REQUIRED_FIELDS,
	PVP_COINFLIP_GAME_REQUIRED_FIELDS,
	type PvpCoinflipCancelInput,
	type PvpCoinflipCreateInput,
	type PvpCoinflipJoinInput,
	RANGE_REQUIRED_FIELDS,
	type RangeInput,
	SOCCER_REQUIRED_FIELDS,
	type SoccerInput,
	type StandardTransactionToolInput,
	type TransactionToolInput,
} from '../schemas/index.js';
import type { ReadOnlyPlan, ToolTextResult } from '../types.js';
import {
	assertTrustedExecutionConfig,
	asTextResponse,
	finishTransaction,
	getConfigInput,
	getMode,
} from './shared.js';

type BetTransactionToolInput =
	| StandardTransactionToolInput
	| PvpCoinflipCreateInput
	| PvpCoinflipJoinInput;

type StakeOptions = Awaited<ReturnType<typeof stakeOptions>>;

type GameTool = {
	input: TransactionToolInput;
	game: Game;
	action?: PvPCoinflipAction | undefined;
	requiredInputs: ReadonlyArray<string>;
	note: string;
};

/** The validated inputs of a transaction that is not only planned. */
type PreparedGameTransaction = Pick<TransactionSummaryContext, 'stakeDisplay' | 'gameInputs'> & {
	createTransaction: (options: {
		bundle: SugarClientBundle;
		context: TransactionSummaryContext;
	}) => Promise<Transaction>;
};

const BET_COUNT_LIMITS: Partial<Record<Game, { parameter: string; label: string }>> = {
	keno: { parameter: 'max_number_of_games', label: 'games' },
	limbo: { parameter: 'max_number_of_games', label: 'games' },
	plinko: { parameter: 'max_number_of_balls', label: 'balls' },
	range: { parameter: 'max_number_of_games', label: 'games' },
	soccer: { parameter: 'max_number_of_shots', label: 'shots' },
	wheel: { parameter: 'max_number_of_spins', label: 'spins' },
};

export function buildCoinflipTransactionTool(input: CoinflipInput = {}): Promise<ToolTextResult> {
	return buildStandardGameTransactionTool({
		input,
		game: 'coinflip',
		requiredInputs: COINFLIP_REQUIRED_FIELDS,
		note: 'Uses the configured SweetHouse object, Pyth price info, clock, and randomness objects.',
		readGameInputs: () => ({
			side: requireChoice({ value: input.side, choices: COIN_SIDES, fieldName: 'side' }),
		}),
		toBet: (options) => ({ game: 'coinflip', ...options }),
	});
}

export function buildLimboTransactionTool(input: LimboInput = {}): Promise<ToolTextResult> {
	return buildStandardGameTransactionTool({
		input,
		game: 'limbo',
		requiredInputs: LIMBO_REQUIRED_FIELDS,
		note: 'Target multiplier is encoded by @sugarcasino/sdk using the public fixed-point utility defaults.',
		readGameInputs: () => ({
			targetMultiplier: requireNumber({
				value: input.targetMultiplier,
				fieldName: 'targetMultiplier',
			}),
		}),
		toBet: (options) => ({ game: 'limbo', ...options }),
	});
}

export function buildKenoTransactionTool(input: KenoInput = {}): Promise<ToolTextResult> {
	return buildStandardGameTransactionTool({
		input,
		game: 'keno',
		requiredInputs: KENO_REQUIRED_FIELDS,
		note: 'Config id and picks select the on-chain Keno board configuration and numbers.',
		readGameInputs: () => ({
			configId: requireNumber({ value: input.configId, fieldName: 'configId' }),
			picks: requireNumberArray({ value: input.picks, fieldName: 'picks' }),
		}),
		toBet: (options) => ({ game: 'keno', ...options }),
	});
}

function buildConfigIdTransactionTool({
	input,
	game,
}: {
	input: ConfigIdInput;
	game: Extract<StandardGame, 'plinko' | 'wheel'>;
}): Promise<ToolTextResult> {
	return buildStandardGameTransactionTool({
		input,
		game,
		requiredInputs: CONFIG_ID_REQUIRED_FIELDS,
		note: 'Config id selects the on-chain game configuration.',
		readGameInputs: () => ({
			configId: requireNumber({ value: input.configId, fieldName: 'configId' }),
		}),
		toBet: (options) => ({ game, ...options }),
	});
}

export function buildPlinkoTransactionTool(input: ConfigIdInput = {}): Promise<ToolTextResult> {
	return buildConfigIdTransactionTool({ input, game: 'plinko' });
}

export function buildWheelTransactionTool(input: ConfigIdInput = {}): Promise<ToolTextResult> {
	return buildConfigIdTransactionTool({ input, game: 'wheel' });
}

export function buildRangeTransactionTool(input: RangeInput = {}): Promise<ToolTextResult> {
	return buildStandardGameTransactionTool({
		input,
		game: 'range',
		requiredInputs: RANGE_REQUIRED_FIELDS,
		note: 'Range points are normalized by @sugarcasino/sdk before Move call construction.',
		readGameInputs: () => ({
			leftPoint: requireNumber({ value: input.leftPoint, fieldName: 'leftPoint' }),
			rightPoint: requireNumber({ value: input.rightPoint, fieldName: 'rightPoint' }),
			outOfRange: Boolean(input.outOfRange),
		}),
		toBet: (options) => ({ game: 'range', ...options }),
	});
}

export function buildSoccerTransactionTool(input: SoccerInput = {}): Promise<ToolTextResult> {
	return buildStandardGameTransactionTool({
		input,
		game: 'soccer',
		requiredInputs: SOCCER_REQUIRED_FIELDS,
		note: 'Config, country, and shot zone ids select the on-chain Soccer game settings.',
		readGameInputs: () => ({
			configId: requireNumber({ value: input.configId, fieldName: 'configId' }),
			countryId: requireNumber({ value: input.countryId, fieldName: 'countryId' }),
			shotZoneId: requireNumber({ value: input.shotZoneId, fieldName: 'shotZoneId' }),
		}),
		toBet: (options) => ({ game: 'soccer', ...options }),
	});
}

export function buildPvpCoinflipCreateTransactionTool(
	input: PvpCoinflipCreateInput = {},
): Promise<ToolTextResult> {
	return buildTransactionTool({
		input,
		game: 'pvp-coinflip',
		action: 'create',
		requiredInputs: PVP_COINFLIP_CREATE_REQUIRED_FIELDS,
		note: 'Creates an unresolved PvP Coinflip lobby without signing or executing the transaction.',
		prepare: () => {
			const creatorSide = requireChoice({
				value: input.creatorSide,
				choices: COIN_SIDES,
				fieldName: 'creatorSide',
			});
			return {
				stakeDisplay: toCurrencyAmountText({ value: input.stake, fieldName: 'stake' }),
				gameInputs: {
					creatorSide,
					...(input.isPrivate == null ? {} : { isPrivate: input.isPrivate }),
				},
				createTransaction: async ({ bundle, context }) =>
					bundle.client.sugar.tx.pvpCoinflip.createGame({
						...(await gameTransactionOptions({ input, bundle })),
						stake: convertedStake(context),
						side: creatorSide,
						isPrivate: input.isPrivate,
					}),
			};
		},
	});
}

export function buildPvpCoinflipJoinTransactionTool(
	input: PvpCoinflipJoinInput = {},
): Promise<ToolTextResult> {
	return buildTransactionTool({
		input,
		game: 'pvp-coinflip',
		action: 'join',
		requiredInputs: PVP_COINFLIP_GAME_REQUIRED_FIELDS,
		note: 'Join resolves the live game object during transaction build so the SDK can source the matching stake.',
		prepare: () => {
			const gameId = requireString({ value: input.gameId, fieldName: 'gameId' });
			return {
				gameInputs: { gameId },
				createTransaction: async ({ bundle, context }) => {
					const options = await gameTransactionOptions({ input, bundle });
					const { decimals } = coinMetadataForAmount({
						config: bundle.config,
						coinType: input.coinType,
					});
					const { json } = await bundle.client.sugar.bcs.PvPCoinflipGame.get({
						client: bundle.client,
						objectId: gameId,
					});
					const stake = BigInt(json.stake_per_player);
					if (
						input.maxStake != null &&
						stake > toBaseUnits({ value: input.maxStake, fieldName: 'maxStake', decimals })
					) {
						throw new RangeError('Lobby stake exceeds maxStake.');
					}
					context.stake = stake;
					context.stakeDisplay = formatBaseUnitAmount({ value: stake, decimals });
					return bundle.client.sugar.tx.pvpCoinflip.joinGame({
						...options,
						gameId,
						maxStake: stake,
					});
				},
			};
		},
	});
}

export function buildPvpCoinflipCancelTransactionTool(
	input: PvpCoinflipCancelInput = {},
): Promise<ToolTextResult> {
	return buildTransactionTool({
		input,
		game: 'pvp-coinflip',
		action: 'cancel',
		requiredInputs: PVP_COINFLIP_GAME_REQUIRED_FIELDS,
		note: 'The game creator is the sender of the cancellation transaction.',
		prepare: () => {
			const gameId = requireString({ value: input.gameId, fieldName: 'gameId' });
			return {
				gameInputs: { gameId },
				createTransaction: async ({ bundle }) =>
					bundle.client.sugar.tx.pvpCoinflip.cancelGame({
						...(await cancelTransactionOptions({ input, bundle })),
						gameId,
					}),
			};
		},
	});
}

function gameMoveAction({ game, action }: { game: Game; action: PvPCoinflipAction | undefined }) {
	if (game !== 'pvp-coinflip') {
		return { module: game, functionName: 'play_v2' };
	}
	if (!action) {
		throw new TypeError('Missing PvP action.');
	}
	const functionName = { create: 'create_game', join: 'join_game_v2', cancel: 'cancel_game' }[
		action
	];
	return { module: 'pvp_coinflip', functionName };
}

function readOnlyPlan({ input, game, action, requiredInputs, note }: GameTool): ReadOnlyPlan {
	const { config } = createSugarClient(getConfigInput(input));
	const coinType = resolveDefaultCoinType({ config, coinType: input.coinType });
	const { module, functionName } = gameMoveAction({ game, action: action ?? 'create' });
	return {
		mode: 'read-only',
		network: config.network,
		game,
		action,
		config,
		plan: {
			target: `${getSugarPackageId({ config, pkg: game })}::${module}::${functionName}`,
			typeArguments: [coinType],
			requiredInputs: [...requiredInputs],
			notes: [note],
		},
	};
}

async function gameTransactionOptions({
	input,
	bundle,
}: {
	input: BetTransactionToolInput;
	bundle: SugarClientBundle;
}): Promise<
	{ owner: string; coinType: string } & Pick<
		BetTransactionToolInput,
		'metadata' | 'gasBudget' | 'useGasCoin'
	>
> {
	return {
		owner: await resolveTransactionOwner({ input, bundle }),
		coinType: resolveDefaultCoinType({ config: bundle.config, coinType: input.coinType }),
		metadata: input.metadata,
		gasBudget: input.gasBudget,
		useGasCoin: input.useGasCoin,
	};
}

async function cancelTransactionOptions({
	input,
	bundle,
}: {
	input: PvpCoinflipCancelInput;
	bundle: SugarClientBundle;
}): Promise<{ owner: string; coinType: string } & Pick<TransactionToolInput, 'gasBudget'>> {
	return {
		owner: await resolveTransactionOwner({ input, bundle }),
		coinType: resolveDefaultCoinType({ config: bundle.config, coinType: input.coinType }),
		gasBudget: input.gasBudget,
	};
}

async function enforceBetCountLimit({
	game,
	input,
	bundle,
	betCount,
}: {
	game: Game;
	input: TransactionToolInput;
	bundle: SugarClientBundle;
	betCount: number | bigint | undefined;
}): Promise<void> {
	if (betCount == null) {
		return;
	}

	const limit = BET_COUNT_LIMITS[game];
	if (!limit) {
		return;
	}

	const requested = BigInt(betCount);
	const coinType = resolveDefaultCoinType({ config: bundle.config, coinType: input.coinType });
	let max: unknown;
	if (game === 'keno') {
		const configId = 'configId' in input ? input.configId : undefined;
		const { configs } = await bundle.client.sugar.getGameParameters({ game, coinType });
		const config = configs.contents.find(({ key }) => key === configId);
		if (!config) {
			throw new RangeError(`Unknown Keno configId ${configId} for coin type ${coinType}.`);
		}
		max = config.value.max_number_of_games;
	} else {
		const parameters = await bundle.client.sugar.getGameParameters({ game, coinType });
		max = (parameters as Record<string, unknown>)[limit.parameter];
	}
	if (
		(typeof max !== 'bigint' && typeof max !== 'number' && typeof max !== 'string') ||
		!BASE_UNIT_AMOUNT_PATTERN.test(String(max))
	) {
		throw new Error(
			`Unable to read ${limit.parameter} from on-chain ${GAME_LABELS[game]} parameters.`,
		);
	}

	const maximum = BigInt(max);
	if (requested > maximum) {
		throw new RangeError(
			`betCount cannot exceed ${maximum.toString()} ${limit.label} per ${GAME_LABELS[game]} transaction.`,
		);
	}
}

/** BuildTransactionTool converts the stake once, before the bet transaction is created. */
function convertedStake(context: TransactionSummaryContext): bigint {
	if (typeof context.stake !== 'bigint') {
		throw new TypeError('Resolve the stake before building the transaction.');
	}
	return context.stake;
}

async function stakeOptions({
	input,
	bundle,
	context,
}: {
	input: StandardTransactionToolInput;
	bundle: SugarClientBundle;
	context: TransactionSummaryContext;
}): Promise<
	{ owner: string; coinType: string } & Pick<
		BetTransactionToolInput,
		'metadata' | 'gasBudget' | 'useGasCoin'
	> & {
			betCount?: number | bigint | undefined;
			cashStake?: bigint | undefined;
			stake: bigint;
			session?: Awaited<ReturnType<typeof resolvePlaySessionBet>>;
		}
> {
	const options = await gameTransactionOptions({ input, bundle });
	const stake = convertedStake(context);
	return {
		...options,
		stake,
		...(input.executionWallet === 'play-session'
			? { session: await resolvePlaySessionBet({ owner: options.owner, bundle }) }
			: {}),
		...(input.cashStake == null ? {} : { cashStake: BigInt(context.cashStake ?? stake) }),
		// BuildTransactionTool validates betCount once and records it in the summary context.
		...(input.betCount == null ? {} : { betCount: BigInt(context.betCount ?? 1) }),
	};
}

/** Bets on a standard game: `readGameInputs` validates the inputs only this game has. */
function buildStandardGameTransactionTool<
	TGame extends StandardGame,
	TGameInputs extends NonNullable<TransactionSummaryContext['gameInputs']>,
>({
	readGameInputs,
	toBet,
	...tool
}: Omit<GameTool, 'action'> & {
	input: StandardTransactionToolInput;
	game: TGame;
	readGameInputs: () => TGameInputs;
	toBet: (options: StakeOptions & TGameInputs) => CreateGameBetOptions & { game: NoInfer<TGame> };
}): Promise<ToolTextResult> {
	const { input } = tool;
	return buildTransactionTool({
		...tool,
		prepare: () => {
			const gameInputs = readGameInputs();
			return {
				stakeDisplay: toCurrencyAmountText({ value: input.stake, fieldName: 'stake' }),
				gameInputs,
				createTransaction: async ({ bundle, context }) =>
					bundle.client.sugar.tx.createGameBet(
						toBet({ ...(await stakeOptions({ input, bundle, context })), ...gameInputs }),
					),
			};
		},
	});
}

async function buildTransactionTool({
	prepare,
	...tool
}: GameTool & { prepare: () => PreparedGameTransaction }): Promise<ToolTextResult> {
	const { input, game, action } = tool;
	const mode = getMode(input.mode);
	if (mode === 'read-only') {
		return asTextResponse(readOnlyPlan(tool));
	}

	const { stakeDisplay, gameInputs, createTransaction } = prepare();
	assertTrustedExecutionConfig({ mode, input });
	const bundle = createSugarClient(getConfigInput(input));
	const betCount =
		'betCount' in input && input.betCount != null
			? toPositiveInteger({ value: input.betCount, fieldName: 'betCount' })
			: undefined;
	await enforceBetCountLimit({ game, input, bundle, betCount });
	const coinInput = { config: bundle.config, coinType: input.coinType };
	const coin =
		action === 'cancel' ? resolveCoinMetadata(coinInput) : coinMetadataForAmount(coinInput);
	const context: TransactionSummaryContext = {
		game,
		action,
		coinType: coin.coinType,
		coinDecimals: coin.decimals,
		gasBudget: input.gasBudget,
		gameInputs,
		stakeDisplay,
	};
	if (stakeDisplay != null && coin.decimals != null) {
		context.stake = toBaseUnits({
			value: stakeDisplay,
			fieldName: 'stake',
			decimals: coin.decimals,
		});
		if (game !== 'pvp-coinflip') {
			const cashStake =
				'cashStake' in input && input.cashStake != null
					? toBaseUnits({ value: input.cashStake, fieldName: 'cashStake', decimals: coin.decimals })
					: context.stake;
			context.cashStake = String(cashStake);
			context.cashStakeDisplay = formatBaseUnitAmount({
				value: cashStake,
				decimals: coin.decimals,
			});
			context.betCount = String(betCount ?? 1);
		}
	}
	return finishTransaction({
		mode,
		transaction: await createTransaction({ bundle, context }),
		bundle,
		context,
		playSession:
			mode === 'execute' && 'executionWallet' in input && input.executionWallet === 'play-session'
				? { game, gamePackageName: getSugarPackageId({ config: bundle.config, pkg: game }) }
				: undefined,
	});
}
