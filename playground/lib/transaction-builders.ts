import { normalizeStructTag, SUI_DECIMALS } from '@mysten/sui/utils';
import { SUGAR_COINS, type SugarClient } from '@sugarcasino/sdk';
import {
	COIN_SIDES,
	type OpenPlaySessionOptions,
	type PlaySessionAllowanceRef,
	type PlaySessionBetOptions,
} from '@sugarcasino/sdk/games';
import { parseOptionalNumber, toAtomicAmount } from '@/lib/sugar-app';
import type {
	PlaySessionForm,
	PvPAction,
	PvPCoinflipForms,
	PvPCoinflipLobbyGame,
	SharedFields,
	StandardForms,
	StandardGameId,
	StandardSharedFields,
} from '@/lib/sugar-types';
import { NON_NEGATIVE_INTEGER_PATTERN } from '@/lib/validation';

type TxApi = SugarClient['tx'];

export const PREVIEW_PLAYER_ADDRESS = `0x${'0'.repeat(64)}`;

function getBetCountInput(fields: StandardSharedFields) {
	return fields.betCount?.trim() ?? '';
}

function parseBetCount(value: string) {
	if (!NON_NEGATIVE_INTEGER_PATTERN.test(value)) {
		throw new TypeError('Bet count must be a whole number.');
	}

	const betCount = BigInt(value);
	if (betCount < BigInt(1)) {
		throw new RangeError('Bet count must be at least 1.');
	}

	return betCount;
}

function buildSharedOptions(
	owner: string,
	coinType: string,
	coinDecimals: number,
	fields: SharedFields,
) {
	const atomicStake = toAtomicAmount(fields.stake, coinDecimals);
	const baseOptions = {
		owner,
		coinType,
		stake: atomicStake,
	};
	const codeLines = [
		`owner: '${owner}',`,
		`coinType: '${coinType}',`,
		`stake: ${atomicStake.toString()}n,`,
	];

	return {
		baseOptions,
		codeLines,
	};
}

function buildStandardSharedOptions(
	owner: string,
	coinType: string,
	coinDecimals: number,
	fields: StandardSharedFields,
) {
	const { baseOptions, codeLines } = buildSharedOptions(owner, coinType, coinDecimals, fields);
	const rawBetCount = getBetCountInput(fields);

	if (rawBetCount) {
		codeLines.push(`betCount: ${rawBetCount}n,`);
	}

	return {
		baseOptions: { ...baseOptions, betCount: rawBetCount ? parseBetCount(rawBetCount) : undefined },
		codeLines,
	};
}

function toCodeBlock(factoryLine: string, codeLines: Array<string>) {
	const objectPrefix = factoryLine.endsWith('{') ? '' : '{';
	return `${factoryLine}${objectPrefix}\n${codeLines.map((line) => `\t${line}`).join('\n')}\n});`;
}

function parseKenoPicks(value: Array<string>) {
	const picks = value.map(Number);

	if (picks.some((pick) => !Number.isSafeInteger(pick))) {
		throw new TypeError('Keno picks must be whole numbers.');
	}

	return picks;
}

export type ReviewedPvPLobby = Pick<PvPCoinflipLobbyGame, 'id' | 'coin_type' | 'stake_per_player'>;

export function getReviewedLobbyStake(
	lobby: ReviewedPvPLobby | null | undefined,
	gameId: string,
	coinType: string,
) {
	if (
		lobby?.id !== gameId.trim() ||
		normalizeStructTag(lobby.coin_type) !== normalizeStructTag(coinType)
	) {
		return null;
	}

	return BigInt(lobby.stake_per_player);
}

export function buildPvPPreviewFallback(
	action: 'join' | 'cancel',
	{
		owner,
		coinType,
	}: {
		owner: string;
		coinType: string;
	},
) {
	return toCodeBlock(`const tx = client.sugar.tx.pvpCoinflip.${action}Game(`, [
		`owner: '${owner}',`,
		`coinType: '${coinType}',`,
		`gameId: '0xGAME_ID',`,
		...(action === 'join' ? ['maxStake: reviewedStakeInBaseUnits,'] : []),
	]);
}

export function buildStandardTransaction(
	client: { sugar: SugarClient },
	gameId: StandardGameId,
	form: StandardForms[StandardGameId],
	owner: string,
	coinDecimals: number,
	coinType: string,
	session?: PlaySessionBetOptions,
) {
	const shared = buildStandardSharedOptions(owner, coinType, coinDecimals, form);
	const { codeLines } = shared;
	const baseOptions = { ...shared.baseOptions, session };
	const txApi: TxApi = client.sugar.tx;
	let transaction: ReturnType<TxApi['createGameBet']>;

	switch (gameId) {
		case 'coinflip': {
			const side =
				'side' in form ? COIN_SIDES.find((candidate) => candidate === form.side) : undefined;
			if (!side) {
				throw new TypeError('Form does not match the selected game.');
			}
			codeLines.push(`side: '${side}',`);
			transaction = txApi.createGameBet({ game: 'coinflip', ...baseOptions, side });
			break;
		}
		case 'keno': {
			if (!('picks' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			const picks = parseKenoPicks(form.picks);
			codeLines.push(`configId: ${Number(form.configId)},`, `picks: [${picks.join(', ')}],`);
			transaction = txApi.createGameBet({
				game: 'keno',
				...baseOptions,
				configId: Number(form.configId),
				picks,
			});
			break;
		}
		case 'limbo': {
			if (!('targetMultiplier' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			codeLines.push(`targetMultiplier: ${Number(form.targetMultiplier)},`);
			const scale = parseOptionalNumber(form.scale);
			if (scale != null) {
				codeLines.push(`scale: ${scale},`);
			}
			transaction = txApi.createGameBet({
				game: 'limbo',
				...baseOptions,
				targetMultiplier: Number(form.targetMultiplier),
				scale,
			});
			break;
		}
		case 'plinko': {
			if (!('configId' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			codeLines.push(`configId: ${Number(form.configId)},`);
			transaction = txApi.createGameBet({
				game: 'plinko',
				...baseOptions,
				configId: Number(form.configId),
			});
			break;
		}
		case 'range': {
			if (!('leftPoint' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			codeLines.push(
				`leftPoint: ${Number(form.leftPoint)},`,
				`rightPoint: ${Number(form.rightPoint)},`,
				`outOfRange: ${form.outOfRange},`,
			);
			const scale = parseOptionalNumber(form.scale);
			if (scale != null) {
				codeLines.push(`scale: ${scale},`);
			}
			transaction = txApi.createGameBet({
				game: 'range',
				...baseOptions,
				leftPoint: Number(form.leftPoint),
				rightPoint: Number(form.rightPoint),
				outOfRange: form.outOfRange,
				scale,
			});
			break;
		}
		case 'soccer': {
			if (!('countryId' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			codeLines.push(
				`configId: ${Number(form.configId)},`,
				`countryId: ${Number(form.countryId)},`,
				`shotZoneId: ${Number(form.shotZoneId)},`,
			);
			transaction = txApi.createGameBet({
				game: 'soccer',
				...baseOptions,
				configId: Number(form.configId),
				countryId: Number(form.countryId),
				shotZoneId: Number(form.shotZoneId),
			});
			break;
		}
		case 'wheel': {
			if (!('configId' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			codeLines.push(`configId: ${Number(form.configId)},`);
			transaction = txApi.createGameBet({
				game: 'wheel',
				...baseOptions,
				configId: Number(form.configId),
			});
			break;
		}
	}

	if (session) {
		codeLines.push(
			'session: {',
			`\taddress: sessionKeypair.toSuiAddress(), // ${session.address}`,
			`\ttermsId: '${session.termsId}',`,
			`\tallowanceId: '${session.allowanceId}',`,
			'},',
		);
	}
	const code = toCodeBlock(`const tx = client.sugar.tx.createGameBet({`, [
		`game: '${gameId}',`,
		...codeLines,
	]);

	return {
		transaction,
		code: session
			? `${code}\n// The session key signs: no wallet prompt.\nawait sessionKeypair.signAndExecuteTransaction({ transaction: tx, client });`
			: code,
	};
}

function toOptionalAtomicAmount(value: string, decimals: number, label: string) {
	return value.trim() === '' ? undefined : toAtomicAmount(value, decimals, label);
}

/**
 * Options of `client.sugar.tx.playSession.open` from the session form. Expiry stays relative so
 * that the caller sets `expiresAtMs` when it signs, exactly as the preview shows.
 */
export function buildOpenPlaySessionOptions(
	client: { sugar: SugarClient },
	form: PlaySessionForm,
	owner: string,
	session: string,
	revoke: Array<PlaySessionAllowanceRef>,
) {
	const config = client.sugar.getConfig().coins;
	const coins = SUGAR_COINS.filter((coin) => form.coins[coin].enabled).map((coin) => ({
		coinType: config[coin].coinType,
		stakeLimit: toOptionalAtomicAmount(
			form.coins[coin].stakeLimit,
			config[coin].decimals,
			'Stake limit',
		),
		deposit: toOptionalAtomicAmount(form.coins[coin].deposit, config[coin].decimals, 'Deposit'),
	}));
	if (coins.length === 0) {
		throw new TypeError('Choose at least one coin for the session.');
	}
	const expiresInMinutes = form.expiresInMinutes.trim();
	if (
		expiresInMinutes !== '' &&
		(!NON_NEGATIVE_INTEGER_PATTERN.test(expiresInMinutes) || Number(expiresInMinutes) < 1)
	) {
		throw new TypeError('Expiry must be a whole number of minutes, at least 1.');
	}
	const gasFloat = toOptionalAtomicAmount(form.gasFloat, SUI_DECIMALS, 'Gas float');
	const options = {
		owner,
		session,
		coins,
		gasFloat,
		revoke,
	} satisfies Omit<OpenPlaySessionOptions, 'expiresAtMs'>;

	const codeLines = [
		`owner: '${owner}',`,
		`session: sessionKeypair.toSuiAddress(), // ${session}`,
		'coins: [',
		...coins.map(
			({ coinType, stakeLimit, deposit }) =>
				`\t{ coinType: '${coinType}'${stakeLimit == null ? '' : `, stakeLimit: ${stakeLimit}n`}${deposit == null ? '' : `, deposit: ${deposit}n`} },`,
		),
		'],',
		...(expiresInMinutes === '' ? [] : [`expiresAtMs: Date.now() + ${expiresInMinutes} * 60_000,`]),
		...(gasFloat == null ? [] : [`gasFloat: ${gasFloat}n,`]),
		...(revoke.length === 0
			? []
			: [
					'revoke: [',
					...revoke.map(
						({ coinType, capId, allowanceId }) =>
							`\t{ coinType: '${coinType}', capId: '${capId}', allowanceId: '${allowanceId}' },`,
					),
					'],',
				]),
	];

	return {
		options,
		expiresInMinutes: expiresInMinutes === '' ? undefined : Number(expiresInMinutes),
		code: toCodeBlock('const tx = client.sugar.tx.playSession.open({', codeLines),
	};
}

export function buildPvPTransaction(
	client: { sugar: SugarClient },
	action: PvPAction,
	form: PvPCoinflipForms[PvPAction],
	owner: string,
	coinDecimals: number,
	coinType: string,
	reviewedLobby?: ReviewedPvPLobby | null,
) {
	const txApi = client.sugar.tx.pvpCoinflip;
	switch (action) {
		case 'create': {
			if (!('side' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			const { baseOptions, codeLines } = buildSharedOptions(owner, coinType, coinDecimals, form);
			codeLines.push(`side: '${form.side}',`, `isPrivate: ${form.isPrivate},`);
			return {
				transaction: txApi.createGame({
					...baseOptions,
					side: form.side,
					isPrivate: form.isPrivate,
				}),
				code: toCodeBlock('const tx = client.sugar.tx.pvpCoinflip.createGame(', codeLines),
			};
		}
		case 'join':
		case 'cancel': {
			if (!('gameId' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			const gameId = form.gameId?.trim() ?? '';
			const options = { owner, coinType, gameId };
			const codeLines = [`owner: '${owner}',`, `coinType: '${coinType}',`, `gameId: '${gameId}',`];
			if (action === 'join') {
				const maxStake = getReviewedLobbyStake(reviewedLobby, gameId, coinType);
				if (maxStake == null) {
					throw new Error('Select a PvP lobby card to review the stake for this currency.');
				}
				codeLines.push(`maxStake: ${maxStake}n,`);
				return {
					transaction: txApi.joinGame({ ...options, maxStake }),
					code: toCodeBlock('const tx = client.sugar.tx.pvpCoinflip.joinGame(', codeLines),
				};
			}
			return {
				transaction: txApi.cancelGame(options),
				code: toCodeBlock('const tx = client.sugar.tx.pvpCoinflip.cancelGame(', codeLines),
			};
		}
		default:
			throw new RangeError(
				'Invalid PvP Coinflip action. Choose an available action and try again.',
				{ cause: action satisfies never },
			);
	}
}
