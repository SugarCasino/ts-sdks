// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import type { Transaction } from '@mysten/sui/transactions';
import {
	COIN_SIDES,
	type Game,
	type PvPCoinflipAction,
	type StandardGame,
} from '@sugarcasino/sdk/games';
import {
	buildTransactionResult,
	createSugarClient,
	executeSessionTransaction,
	type ReadOnlyPlan,
	resolveDefaultCoinType,
	type SugarClientBundle,
	type ToolTextResult,
	type TransactionSummaryContext,
} from '../../runtime/index.js';
import {
	BASE_UNIT_AMOUNT_PATTERN,
	formatBaseUnitAmount,
	POSITIVE_INTEGER_PATTERN,
	toBaseUnits,
	toCurrencyAmountText,
} from '../../utils/index.js';
import { requireChoice, requireString } from '../../utils/validation.js';
import { loadSessionSigner } from '../../wallet/index.js';
import { verifiedSessionBytes } from '../../wallet/session-transaction.js';
import type {
	CoinflipInput,
	ConfigIdInput,
	KenoInput,
	LimboInput,
	PvpCoinflipCancelInput,
	PvpCoinflipCreateInput,
	PvpCoinflipJoinInput,
	RangeInput,
	SoccerInput,
	StandardTransactionToolInput,
	TransactionToolInput,
} from '../schemas/index.js';
import {
	asTextResponse,
	coinMetadataForAmount,
	GAME_LABELS,
	getConfigInput,
	getMode,
	getSugarPackageId,
	requestBrowserExecution,
	resolveCoinMetadata,
	resolveTransactionOwner,
} from './shared.js';

type BetTransactionToolInput =
	| StandardTransactionToolInput
	| PvpCoinflipCreateInput
	| PvpCoinflipJoinInput;

export async function buildCoinflipTransactionTool(
	input: CoinflipInput = {},
): Promise<ToolTextResult> {
	if (getMode(input.mode) === 'read-only') {
		return asTextResponse(
			readOnlyPlan({
				input,
				game: 'coinflip',
				requiredInputs: ['owner', 'stake', 'side'],
				notes: [
					'Uses the configured SweetHouse object, Pyth price info, clock, and randomness objects.',
				],
			}),
		);
	}

	const side = requireChoice({ value: input.side, choices: COIN_SIDES, fieldName: 'side' });
	return buildTransactionTool({
		input,
		game: 'coinflip',
		stakeDisplay: toCurrencyAmountText({ value: input.stake, fieldName: 'stake' }),
		gameInputs: { side },
		createTransaction: async (bundle) =>
			bundle.client.sugar.tx.createGameBet({
				game: 'coinflip',
				...(await stakeOptions({ input, bundle })),
				side,
			}),
	});
}

export async function buildLimboTransactionTool(input: LimboInput = {}): Promise<ToolTextResult> {
	if (getMode(input.mode) === 'read-only') {
		return asTextResponse(
			readOnlyPlan({
				input,
				game: 'limbo',
				requiredInputs: ['owner', 'stake', 'targetMultiplier'],
				notes: [
					'Target multiplier is encoded by @sugarcasino/sdk using the public fixed-point utility defaults.',
				],
			}),
		);
	}

	const targetMultiplier = requireNumber({
		value: input.targetMultiplier,
		fieldName: 'targetMultiplier',
	});
	return buildTransactionTool({
		input,
		game: 'limbo',
		stakeDisplay: toCurrencyAmountText({ value: input.stake, fieldName: 'stake' }),
		gameInputs: { targetMultiplier },
		createTransaction: async (bundle) =>
			bundle.client.sugar.tx.createGameBet({
				game: 'limbo',
				...(await stakeOptions({ input, bundle })),
				targetMultiplier,
			}),
	});
}

export async function buildKenoTransactionTool(input: KenoInput = {}): Promise<ToolTextResult> {
	if (getMode(input.mode) === 'read-only') {
		return asTextResponse(
			readOnlyPlan({
				input,
				game: 'keno',
				requiredInputs: ['owner', 'stake', 'configId', 'picks'],
				notes: ['Config id and picks select the on-chain Keno board configuration and numbers.'],
			}),
		);
	}

	const configId = requireNumber({ value: input.configId, fieldName: 'configId' });
	const picks = requireNumberArray({ value: input.picks, fieldName: 'picks' });
	return buildTransactionTool({
		input,
		game: 'keno',
		stakeDisplay: toCurrencyAmountText({ value: input.stake, fieldName: 'stake' }),
		gameInputs: { configId, picks },
		createTransaction: async (bundle) =>
			bundle.client.sugar.tx.createGameBet({
				game: 'keno',
				...(await stakeOptions({ input, bundle })),
				configId,
				picks,
			}),
	});
}

async function buildConfigIdTransactionTool({
	input,
	game,
}: {
	input: ConfigIdInput;
	game: Extract<StandardGame, 'plinko' | 'wheel'>;
}): Promise<ToolTextResult> {
	if (getMode(input.mode) === 'read-only') {
		return asTextResponse(
			readOnlyPlan({
				input,
				game,
				requiredInputs: ['owner', 'stake', 'configId'],
				notes: ['Config id selects the on-chain game configuration.'],
			}),
		);
	}

	const configId = requireNumber({ value: input.configId, fieldName: 'configId' });
	return buildTransactionTool({
		input,
		game,
		stakeDisplay: toCurrencyAmountText({ value: input.stake, fieldName: 'stake' }),
		gameInputs: { configId },
		createTransaction: async (bundle) =>
			bundle.client.sugar.tx.createGameBet({
				game,
				...(await stakeOptions({ input, bundle })),
				configId,
			}),
	});
}

export function buildPlinkoTransactionTool(input: ConfigIdInput = {}): Promise<ToolTextResult> {
	return buildConfigIdTransactionTool({ input, game: 'plinko' });
}

export function buildWheelTransactionTool(input: ConfigIdInput = {}): Promise<ToolTextResult> {
	return buildConfigIdTransactionTool({ input, game: 'wheel' });
}

export async function buildRangeTransactionTool(input: RangeInput = {}): Promise<ToolTextResult> {
	if (getMode(input.mode) === 'read-only') {
		return asTextResponse(
			readOnlyPlan({
				input,
				game: 'range',
				requiredInputs: ['owner', 'stake', 'leftPoint', 'rightPoint'],
				notes: ['Range points are normalized by @sugarcasino/sdk before Move call construction.'],
			}),
		);
	}

	const leftPoint = requireNumber({ value: input.leftPoint, fieldName: 'leftPoint' });
	const rightPoint = requireNumber({ value: input.rightPoint, fieldName: 'rightPoint' });
	const outOfRange = Boolean(input.outOfRange);
	return buildTransactionTool({
		input,
		game: 'range',
		stakeDisplay: toCurrencyAmountText({ value: input.stake, fieldName: 'stake' }),
		gameInputs: { leftPoint, rightPoint, outOfRange },
		createTransaction: async (bundle) =>
			bundle.client.sugar.tx.createGameBet({
				game: 'range',
				...(await stakeOptions({ input, bundle })),
				leftPoint,
				rightPoint,
				outOfRange,
			}),
	});
}

export async function buildSoccerTransactionTool(input: SoccerInput = {}): Promise<ToolTextResult> {
	if (getMode(input.mode) === 'read-only') {
		return asTextResponse(
			readOnlyPlan({
				input,
				game: 'soccer',
				requiredInputs: ['owner', 'stake', 'configId', 'countryId', 'shotZoneId'],
				notes: ['Config, country, and shot zone ids select the on-chain Soccer game settings.'],
			}),
		);
	}

	const configId = requireNumber({ value: input.configId, fieldName: 'configId' });
	const countryId = requireNumber({ value: input.countryId, fieldName: 'countryId' });
	const shotZoneId = requireNumber({ value: input.shotZoneId, fieldName: 'shotZoneId' });
	return buildTransactionTool({
		input,
		game: 'soccer',
		stakeDisplay: toCurrencyAmountText({ value: input.stake, fieldName: 'stake' }),
		gameInputs: { configId, countryId, shotZoneId },
		createTransaction: async (bundle) =>
			bundle.client.sugar.tx.createGameBet({
				game: 'soccer',
				...(await stakeOptions({ input, bundle })),
				configId,
				countryId,
				shotZoneId,
			}),
	});
}

export async function buildPvpCoinflipCreateTransactionTool(
	input: PvpCoinflipCreateInput = {},
): Promise<ToolTextResult> {
	if (getMode(input.mode) === 'read-only') {
		return asTextResponse(
			readOnlyPlan({
				input,
				game: 'pvp-coinflip',
				action: 'create',
				requiredInputs: ['owner', 'stake', 'creatorSide'],
				notes: [
					'Creates an unresolved PvP Coinflip lobby without signing or executing the transaction.',
				],
			}),
		);
	}

	const creatorSide = requireChoice({
		value: input.creatorSide,
		choices: COIN_SIDES,
		fieldName: 'creatorSide',
	});
	return buildTransactionTool({
		input,
		game: 'pvp-coinflip',
		action: 'create',
		stakeDisplay: toCurrencyAmountText({ value: input.stake, fieldName: 'stake' }),
		gameInputs: {
			creatorSide,
			...(input.isPrivate == null ? {} : { isPrivate: input.isPrivate }),
		},
		createTransaction: async (bundle) => {
			const { decimals } = coinMetadataForAmount({
				config: bundle.config,
				coinType: input.coinType,
			});
			return bundle.client.sugar.tx.pvpCoinflip.createGame({
				...(await gameTransactionOptions({ input, bundle })),
				stake: toBaseUnits({ value: input.stake, fieldName: 'stake', decimals }),
				side: creatorSide,
				isPrivate: input.isPrivate,
			});
		},
	});
}

export async function buildPvpCoinflipJoinTransactionTool(
	input: PvpCoinflipJoinInput = {},
): Promise<ToolTextResult> {
	if (getMode(input.mode) === 'read-only') {
		return asTextResponse(
			readOnlyPlan({
				input,
				game: 'pvp-coinflip',
				action: 'join',
				requiredInputs: ['owner', 'gameId'],
				notes: [
					'Join resolves the live game object during transaction build so the SDK can source the matching stake.',
				],
			}),
		);
	}

	if (
		getMode(input.mode) === 'execute' &&
		input.executionWallet === 'session' &&
		input.maxStake == null
	) {
		throw new Error('Session execution requires maxStake.');
	}
	const gameId = requireString({ value: input.gameId, fieldName: 'gameId' });
	return buildTransactionTool({
		input,
		game: 'pvp-coinflip',
		action: 'join',
		gameInputs: { gameId },
		createTransaction: async (bundle, context) => {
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
			return bundle.client.sugar.tx.pvpCoinflip.joinGame({ ...options, gameId, maxStake: stake });
		},
	});
}

export async function buildPvpCoinflipCancelTransactionTool(
	input: PvpCoinflipCancelInput = {},
): Promise<ToolTextResult> {
	if (getMode(input.mode) === 'read-only') {
		return asTextResponse(
			readOnlyPlan({
				input,
				game: 'pvp-coinflip',
				action: 'cancel',
				requiredInputs: ['owner', 'gameId'],
				notes: ['The game creator is the sender of the cancellation transaction.'],
			}),
		);
	}

	const gameId = requireString({ value: input.gameId, fieldName: 'gameId' });
	return buildTransactionTool({
		input,
		game: 'pvp-coinflip',
		action: 'cancel',
		gameInputs: { gameId },
		createTransaction: async (bundle) =>
			bundle.client.sugar.tx.pvpCoinflip.cancelGame({
				...(await cancelTransactionOptions({ input, bundle })),
				gameId,
			}),
	});
}

const BET_COUNT_LIMITS: Partial<Record<Game, { parameter: string; label: string }>> = {
	keno: { parameter: 'max_number_of_games', label: 'games' },
	limbo: { parameter: 'max_number_of_games', label: 'games' },
	plinko: { parameter: 'max_number_of_balls', label: 'balls' },
	range: { parameter: 'max_number_of_games', label: 'games' },
	soccer: { parameter: 'max_number_of_shots', label: 'shots' },
	wheel: { parameter: 'max_number_of_spins', label: 'spins' },
};

function toPositiveInteger({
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

function requireNumber({ value, fieldName }: { value: unknown; fieldName: string }): number {
	if (typeof value === 'number' && Number.isFinite(value)) {
		return value;
	}
	throw new TypeError(`Missing or invalid numeric field: ${fieldName}.`);
}

function requireNumberArray({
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

function gameMoveAction(game: Game, action: PvPCoinflipAction | undefined) {
	if (game !== 'pvp-coinflip') {
		return { module: game, functionName: 'play_v2' };
	}
	if (!action) {
		throw new Error('Missing PvP session action.');
	}
	const functionName = { create: 'create_game', join: 'join_game_v2', cancel: 'cancel_game' }[
		action
	];
	return { module: 'pvp_coinflip', functionName };
}

function readOnlyPlan({
	input,
	game,
	action,
	requiredInputs,
	notes,
}: {
	input: TransactionToolInput;
	game: Game;
	action?: PvPCoinflipAction | undefined;
	requiredInputs: Array<string>;
	notes: Array<string>;
}): ReadOnlyPlan {
	const { config } = createSugarClient(getConfigInput(input));
	const coinType = resolveDefaultCoinType({ config, coinType: input.coinType });
	const { module, functionName } = gameMoveAction(game, action ?? 'create');
	return {
		mode: 'read-only',
		network: config.network,
		game,
		action,
		config,
		plan: {
			target: `${getSugarPackageId({ config, pkg: game })}::${module}::${functionName}`,
			typeArguments: [coinType],
			requiredInputs,
			notes,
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
		owner: await resolveTransactionOwner({ input, bundle, operation: 'games' }),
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
		owner: await resolveTransactionOwner({ input, bundle, operation: 'games' }),
		coinType: resolveDefaultCoinType({ config: bundle.config, coinType: input.coinType }),
		gasBudget: input.gasBudget,
	};
}

async function enforceBetCountLimit({
	game,
	input,
	bundle,
}: {
	game: Game;
	input: TransactionToolInput;
	bundle: SugarClientBundle;
}): Promise<void> {
	if (!('betCount' in input) || input.betCount == null) {
		return;
	}

	const limit = BET_COUNT_LIMITS[game];
	if (!limit) {
		return;
	}

	const requested = BigInt(toPositiveInteger({ value: input.betCount, fieldName: 'betCount' }));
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

async function stakeOptions({
	input,
	bundle,
}: {
	input: StandardTransactionToolInput;
	bundle: SugarClientBundle;
}): Promise<
	{ owner: string; coinType: string } & Pick<
		BetTransactionToolInput,
		'metadata' | 'gasBudget' | 'useGasCoin'
	> & {
			betCount?: number | bigint | undefined;
			cashStake?: bigint | undefined;
			stake: bigint;
		}
> {
	const { decimals } = coinMetadataForAmount({ config: bundle.config, coinType: input.coinType });
	return {
		...(await gameTransactionOptions({ input, bundle })),
		stake: toBaseUnits({ value: input.stake, fieldName: 'stake', decimals }),
		...(input.cashStake == null
			? {}
			: {
					cashStake: toBaseUnits({ value: input.cashStake, fieldName: 'cashStake', decimals }),
				}),
		...(input.betCount == null
			? {}
			: { betCount: toPositiveInteger({ value: input.betCount, fieldName: 'betCount' }) }),
	};
}

async function buildTransactionTool({
	input,
	game,
	action,
	createTransaction,
	stakeDisplay,
	gameInputs,
}: {
	input: TransactionToolInput;
	createTransaction: (
		bundle: SugarClientBundle,
		context: TransactionSummaryContext,
	) => Promise<Transaction>;
} & { game: Game } & Pick<
		TransactionSummaryContext,
		'action' | 'stakeDisplay' | 'gameInputs'
	>): Promise<ToolTextResult> {
	const mode = getMode(input.mode);
	if (mode === 'read-only') {
		throw new Error('Handle "read-only" mode before transaction execution.');
	}

	if (
		mode === 'execute' &&
		input.executionWallet === 'session' &&
		(input.config != null || input.providerUrl != null)
	) {
		throw new Error(
			'Session execution uses the trusted Sugar SDK configuration; custom configuration and provider overrides are not allowed.',
		);
	}
	const bundle = createSugarClient(getConfigInput(input));
	await enforceBetCountLimit({ game, input, bundle });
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
		}
	}
	const transaction = await createTransaction(bundle, context);
	const useSession = mode === 'execute' && input.executionWallet === 'session';
	const built = await buildTransactionResult({
		mode: mode === 'execute' ? 'build' : mode,
		transaction,
		config: bundle.config,
		client: bundle.client,
		context,
	});
	if (mode !== 'execute') {
		return asTextResponse(built);
	}
	if (useSession) {
		const signer = await loadSessionSigner(input.sessionWalletId);
		const bytes = await verifiedSessionBytes({
			encoded: built.transactionBytesBase64,
			bundle,
			sender: signer.toSuiAddress(),
			packageName: getSugarPackageId({ config: bundle.config, pkg: game }),
			...gameMoveAction(game, action),
			houseArgument: game === 'pvp-coinflip' && action !== 'create' ? 1 : 0,
			transferResult: game !== 'pvp-coinflip',
		});
		const execution = await executeSessionTransaction({
			transaction: bytes,
			client: bundle.client,
			signer,
		});
		return asTextResponse({
			mode: 'execute',
			network: bundle.config.network,
			config: bundle.config,
			summary: built.summary,
			execution: { wallet: 'session', ...execution },
		});
	}
	return requestBrowserExecution(built);
}
