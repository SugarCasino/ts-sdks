import { normalizeStructTag } from '@mysten/sui/utils';
import type { SugarClient } from '@sugarcasino/sdk';
import {
	COIN_SIDES,
	type PlaySessionBetOptions,
	type PvPCoinflipLobbyGame,
} from '@sugarcasino/sdk/games';
import { parseOptionalNumber, parseRequiredNumber, toAtomicAmount } from '@/lib/sugar-app';
import type {
	PvPAction,
	PvPCoinflipForms,
	PvPLobbyAction,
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

function buildSharedOptions({
	owner,
	coinType,
	coinDecimals,
	fields,
}: {
	owner: string;
	coinType: string;
	coinDecimals: number;
	fields: SharedFields;
}) {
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

function buildStandardSharedOptions({
	owner,
	coinType,
	coinDecimals,
	fields,
}: {
	owner: string;
	coinType: string;
	coinDecimals: number;
	fields: StandardSharedFields;
}) {
	const { baseOptions, codeLines } = buildSharedOptions({ owner, coinType, coinDecimals, fields });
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
	action: PvPLobbyAction,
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

export function buildStandardTransaction({
	client,
	gameId,
	form,
	owner,
	coinDecimals,
	coinType,
	session,
}: {
	client: { sugar: SugarClient };
	gameId: StandardGameId;
	form: StandardForms[StandardGameId];
	owner: string;
	coinDecimals: number;
	coinType: string;
	session?: PlaySessionBetOptions | undefined;
}) {
	const shared = buildStandardSharedOptions({ owner, coinType, coinDecimals, fields: form });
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
			const configId = parseRequiredNumber({ value: form.configId, label: 'Config' });
			const picks = parseKenoPicks(form.picks);
			codeLines.push(`configId: ${configId},`, `picks: [${picks.join(', ')}],`);
			transaction = txApi.createGameBet({
				game: 'keno',
				...baseOptions,
				configId,
				picks,
			});
			break;
		}
		case 'limbo': {
			if (!('targetMultiplier' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			const targetMultiplier = parseRequiredNumber({
				value: form.targetMultiplier,
				label: 'Target multiplier',
			});
			codeLines.push(`targetMultiplier: ${targetMultiplier},`);
			const scale = parseOptionalNumber(form.scale);
			if (scale != null) {
				codeLines.push(`scale: ${scale},`);
			}
			transaction = txApi.createGameBet({
				game: 'limbo',
				...baseOptions,
				targetMultiplier,
				scale,
			});
			break;
		}
		case 'plinko': {
			if (!('configId' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			const configId = parseRequiredNumber({ value: form.configId, label: 'Config' });
			codeLines.push(`configId: ${configId},`);
			transaction = txApi.createGameBet({
				game: 'plinko',
				...baseOptions,
				configId,
			});
			break;
		}
		case 'range': {
			if (!('leftPoint' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			const leftPoint = parseRequiredNumber({ value: form.leftPoint, label: 'Left point' });
			const rightPoint = parseRequiredNumber({ value: form.rightPoint, label: 'Right point' });
			codeLines.push(
				`leftPoint: ${leftPoint},`,
				`rightPoint: ${rightPoint},`,
				`outOfRange: ${form.outOfRange},`,
			);
			const scale = parseOptionalNumber(form.scale);
			if (scale != null) {
				codeLines.push(`scale: ${scale},`);
			}
			transaction = txApi.createGameBet({
				game: 'range',
				...baseOptions,
				leftPoint,
				rightPoint,
				outOfRange: form.outOfRange,
				scale,
			});
			break;
		}
		case 'soccer': {
			if (!('countryId' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			const configId = parseRequiredNumber({ value: form.configId, label: 'Config' });
			const countryId = parseRequiredNumber({ value: form.countryId, label: 'Country' });
			const shotZoneId = parseRequiredNumber({ value: form.shotZoneId, label: 'Shot zone' });
			codeLines.push(
				`configId: ${configId},`,
				`countryId: ${countryId},`,
				`shotZoneId: ${shotZoneId},`,
			);
			transaction = txApi.createGameBet({
				game: 'soccer',
				...baseOptions,
				configId,
				countryId,
				shotZoneId,
			});
			break;
		}
		case 'wheel': {
			if (!('configId' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			const configId = parseRequiredNumber({ value: form.configId, label: 'Config' });
			codeLines.push(`configId: ${configId},`);
			transaction = txApi.createGameBet({
				game: 'wheel',
				...baseOptions,
				configId,
			});
			break;
		}
	}

	if (session) {
		codeLines.push(
			'session: {',
			`\taddress: sessionKeypair.toSuiAddress(), // ${session.address}`,
			`\ttermsId: '${session.termsId}',`,
			'\tallowances, // from getPlaySession',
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

export function buildPvPTransaction({
	client,
	action,
	form,
	owner,
	coinDecimals,
	coinType,
	reviewedLobby,
}: {
	client: { sugar: SugarClient };
	action: PvPAction;
	form: PvPCoinflipForms[PvPAction];
	owner: string;
	coinDecimals: number;
	coinType: string;
	reviewedLobby?: ReviewedPvPLobby | null | undefined;
}) {
	const txApi = client.sugar.tx.pvpCoinflip;
	switch (action) {
		case 'create': {
			if (!('side' in form)) {
				throw new TypeError('Form does not match the selected game.');
			}
			const { baseOptions, codeLines } = buildSharedOptions({
				owner,
				coinType,
				coinDecimals,
				fields: form,
			});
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
