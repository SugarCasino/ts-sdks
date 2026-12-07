import { SuiGrpcClient } from '@mysten/sui/grpc';
import { describe, expect, it, vi } from 'vitest';
import { sugar } from '@sugarcasino/sdk';
import { findSessionBet, type StoredPlaySession, withoutAllowance } from '@/lib/play-session-store';
import { parsePlaygroundEnv } from '@/lib/playground-env';
import { DEFAULT_PLAY_SESSION_FORM } from '@/lib/sugar-app';
import { buildOpenPlaySessionOptions, buildStandardTransaction } from '@/lib/transaction-builders';

const id = (digit: string) => `0x${digit.repeat(64)}`;
const owner = id('1');
const sessionAddress = id('2');
const ids = {
	playSession: id('3'),
	registry: id('4'),
	coinflip: id('5'),
	terms: id('6'),
	allowance: id('7'),
	cap: id('8'),
};

const env = parsePlaygroundEnv({
	playSessionPackageId: ids.playSession,
	playSessionRegistryId: ids.registry,
	gamePackageIds: ` coinflip = ${ids.coinflip} `,
});
const client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'http://localhost' }).$extend(
	sugar({ config: env.config }),
);
const { sui, usdc } = client.sugar.getConfig().coins;
const session = { address: sessionAddress, termsId: ids.terms, allowanceId: ids.allowance };
const stored: StoredPlaySession = {
	key: { address: sessionAddress, secretKey: 'suiprivkey-demo' },
	opened: {
		owner,
		digest: 'digest',
		termsId: ids.terms,
		allowances: [{ coinType: sui.coinType, allowanceId: ids.allowance, capId: ids.cap }],
	},
};

describe('parsePlaygroundEnv', () => {
	it('keeps the SDK defaults without env vars', () => {
		expect(parsePlaygroundEnv({ grpcUrl: ' ', playSessionPackageId: '' })).toStrictEqual({
			grpcUrl: undefined,
			config: { packageIds: {}, objectIds: {} },
		});
	});

	it('configures play sessions and game package overrides', () => {
		expect(client.sugar.getConfig()).toMatchObject({
			packageIds: { playSession: ids.playSession, coinflip: ids.coinflip },
			objectIds: { playSessionRegistry: ids.registry },
		});
	});

	it.each(['coinflip', `pvp-coinflip=${ids.coinflip}`, `dice=${ids.coinflip}`])(
		'rejects the game package pair %j',
		(gamePackageIds) => {
			expect(() => parsePlaygroundEnv({ gamePackageIds })).toThrow(TypeError);
		},
	);
});

describe('findSessionBet', () => {
	it('returns the session for the owner and coin', () => {
		expect(findSessionBet(stored, owner, sui.coinType)).toStrictEqual({
			session,
			secretKey: 'suiprivkey-demo',
		});
	});

	it.each([
		['another owner', id('9'), sui.coinType],
		['another coin', owner, usdc.coinType],
		['no wallet', undefined, sui.coinType],
	])('returns null for %s', (_label, wallet, coinType) => {
		expect(findSessionBet(stored, wallet, coinType)).toBeNull();
	});
});

describe('withoutAllowance', () => {
	it('forgets the session once its last allowance is revoked', () => {
		expect(withoutAllowance(stored, ids.allowance)).toStrictEqual({ ...stored, opened: null });
		expect(withoutAllowance(stored, ids.cap)).toStrictEqual(stored);
	});
});

describe('buildOpenPlaySessionOptions', () => {
	const revoke = [{ coinType: sui.coinType, capId: ids.cap, allowanceId: ids.allowance }];

	it('converts human amounts into options the SDK accepts', () => {
		const form = {
			...DEFAULT_PLAY_SESSION_FORM,
			coins: {
				sui: { enabled: true, stakeLimit: '2.5', deposit: '' },
				usdc: { enabled: true, stakeLimit: '', deposit: '1' },
			},
		};
		const { options, expiresInMinutes, code } = buildOpenPlaySessionOptions(
			client,
			form,
			owner,
			sessionAddress,
			revoke,
		);

		expect(options).toStrictEqual({
			owner,
			session: sessionAddress,
			coins: [
				{ coinType: sui.coinType, stakeLimit: 2_500_000_000n, deposit: undefined },
				{ coinType: usdc.coinType, stakeLimit: undefined, deposit: 1_000_000n },
			],
			gasFloat: 100_000_000n,
			revoke,
		});
		expect(expiresInMinutes).toBe(60);
		expect(code).toContain('expiresAtMs: Date.now() + 60 * 60_000,');
		expect(() => client.sugar.tx.playSession.open({ ...options, expiresAtMs: 1 })).not.toThrow();
	});

	it.each([
		[
			'no coin',
			{
				...DEFAULT_PLAY_SESSION_FORM,
				coins: {
					...DEFAULT_PLAY_SESSION_FORM.coins,
					sui: { ...DEFAULT_PLAY_SESSION_FORM.coins.sui, enabled: false },
				},
			},
			'Choose at least one coin',
		],
		['a zero expiry', { ...DEFAULT_PLAY_SESSION_FORM, expiresInMinutes: '0' }, 'Expiry must be'],
		[
			'an invalid gas float',
			{ ...DEFAULT_PLAY_SESSION_FORM, gasFloat: 'abc' },
			'Gas float must be a positive number.',
		],
	])('rejects %s', (_label, form, message) => {
		expect(() => buildOpenPlaySessionOptions(client, form, owner, sessionAddress, [])).toThrow(
			message,
		);
	});
});

describe('standard bet with a play session', () => {
	it('passes the session to createGameBet and previews session-key signing', () => {
		const createGameBet = vi.spyOn(client.sugar.tx, 'createGameBet');
		const { code } = buildStandardTransaction(
			client,
			'coinflip',
			{ stake: '1', betCount: '', side: 'heads' },
			owner,
			sui.decimals,
			sui.coinType,
			session,
		);

		expect(createGameBet).toHaveBeenCalledWith(
			expect.objectContaining({ game: 'coinflip', owner, stake: 1_000_000_000n, session }),
		);
		expect(code).toContain(`termsId: '${ids.terms}',`);
		expect(code).toContain('await sessionKeypair.signAndExecuteTransaction(');
	});
});
