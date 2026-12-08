import { SuiGrpcClient } from '@mysten/sui/grpc';
import { describe, expect, it, vi } from 'vitest';
import { sugar } from '@sugarcasino/sdk';
import { buildOpenPlaySessionOptions, DEFAULT_PLAY_SESSION_FORM } from '@/lib/play-session-form';
import { findSessionBet, type StoredPlaySession } from '@/lib/play-session-store';
import { parsePlaygroundEnv } from '@/lib/playground-env';
import { buildStandardTransaction } from '@/lib/transaction-builders';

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
const allowances = [{ coinType: sui.coinType, allowanceId: ids.allowance, capId: ids.cap }];
const session = { address: sessionAddress, termsId: ids.terms, allowances };
const stored: StoredPlaySession = {
	key: { address: sessionAddress, secretKey: 'suiprivkey-demo' },
	opened: {
		owner,
		digest: 'digest',
		expiresAtMs: 1,
		termsId: ids.terms,
		allowances,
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

// The session form maps to open options: empty fields fall back to whole balances and no limit.
describe('buildOpenPlaySessionOptions', () => {
	const form = {
		...DEFAULT_PLAY_SESSION_FORM,
		coins: {
			sui: { enabled: true, stakeLimit: '5', deposit: '' },
			usdc: { enabled: true, stakeLimit: '', deposit: '2' },
		},
		metadata: 'referrer=0xabc, casino=demo',
	};

	it('builds coins, expiry, gas float and pinned metadata', () => {
		expect(buildOpenPlaySessionOptions(client, form, { sui: 7n, usdc: 9n }, 1_000)).toStrictEqual({
			coins: [
				{ coinType: sui.coinType, stakeLimit: 5_000_000_000n, deposit: 7n },
				{ coinType: usdc.coinType, stakeLimit: undefined, deposit: 2_000_000n },
			],
			expiresAtMs: 1_000 + 60 * 60_000,
			gasFloat: 100_000_000n,
			metadata: { referrer: '0xabc', casino: 'demo' },
		});
	});

	it.each([
		[
			'no coin',
			{
				...form,
				coins: {
					sui: { ...form.coins.sui, enabled: false },
					usdc: { ...form.coins.usdc, enabled: false },
				},
			},
		],
		['a bad duration', { ...form, expiresInMinutes: '0' }],
		['metadata without a key', { ...form, metadata: '=x' }],
	])('rejects %s', (_, invalid) => {
		expect(() => buildOpenPlaySessionOptions(client, invalid, {}, 0)).toThrow(TypeError);
	});
});
