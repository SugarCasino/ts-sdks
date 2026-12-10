import { SuiGrpcClient } from '@mysten/sui/grpc';
import { describe, expect, it, vi } from 'vitest';
import { sugar } from '@sugarcasino/sdk';
import {
	allowancesToRevoke,
	buildOpenPlaySessionOptions,
	buildPlaySessionCode,
	DEFAULT_PLAY_SESSION_FORM,
	otherLiveSessions,
} from '@/lib/play-session-form';
import { findSessionBet, type LivePlaySession } from '@/lib/play-session-store';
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
const live: LivePlaySession = {
	owner,
	address: sessionAddress,
	termsId: ids.terms,
	allowances,
	expiresAtMs: 1,
	name: 'Laptop',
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
	it('returns the session for its coin', () => {
		expect(findSessionBet({ session: live, coinType: sui.coinType })).toStrictEqual({ session });
	});

	it.each([
		['another coin', live, usdc.coinType],
		['no session', null, sui.coinType],
	])('returns null for %s', (_label, candidate, coinType) => {
		expect(findSessionBet({ session: candidate, coinType })).toBeNull();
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

// The session form maps to open options: empty fields fall back to the SDK defaults.
describe('buildOpenPlaySessionOptions', () => {
	const form = {
		...DEFAULT_PLAY_SESSION_FORM,
		coins: {
			sui: { enabled: true, stakeLimit: '5', deposit: '' },
			usdc: { enabled: true, stakeLimit: '', deposit: '2' },
		},
		metadata: 'referrer=0xabc, casino=demo',
		name: ' iPhone ',
	};

	it('builds coins, expiry, gas float and pinned metadata', () => {
		expect(buildOpenPlaySessionOptions({ client, form, nowMs: 1_000 })).toStrictEqual({
			coins: [
				{ coinType: sui.coinType, stakeLimit: 5_000_000_000n, deposit: undefined },
				{ coinType: usdc.coinType, stakeLimit: undefined, deposit: 2_000_000n },
			],
			expiresAtMs: 1_000 + 60 * 60_000,
			gasFloat: 100_000_000n,
			metadata: { referrer: '0xabc', casino: 'demo' },
			name: 'iPhone',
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
		expect(() => buildOpenPlaySessionOptions({ client, form: invalid, nowMs: 0 })).toThrow(
			TypeError,
		);
	});
});

describe('buildPlaySessionCode', () => {
	it('shows the form settings in the open call', () => {
		const code = buildPlaySessionCode({
			client,
			form: {
				...DEFAULT_PLAY_SESSION_FORM,
				coins: {
					sui: { enabled: true, stakeLimit: '5', deposit: '' },
					usdc: { enabled: false, stakeLimit: '', deposit: '' },
				},
				metadata: 'casino=demo',
			},
			owner: '0xabc',
		});

		expect(code).toContain("const owner = '0xabc';");
		expect(code).toContain(`{ coinType: '${sui.coinType}', stakeLimit: 5000000000n },`);
		expect(code).not.toContain(usdc.coinType);
		expect(code).toContain('  expiresAtMs: Date.now() + 60 * 60_000,');
		expect(code).toContain('  gasFloat: 100000000n,');
		expect(code).toContain('  metadata: {"casino":"demo"},');
	});

	it('still shows the flow for an invalid form', () => {
		const code = buildPlaySessionCode({
			client,
			form: { ...DEFAULT_PLAY_SESSION_FORM, metadata: '=x' },
			owner: null,
		});

		expect(code).toContain("const owner = '<wallet address>';");
		expect(code).toContain('client.sugar.tx.playSession.end(');
	});
});

// One session per device: an opening keeps the live sessions of other devices.
describe('sessions of other devices', () => {
	const allowance = (allowanceId: string, spender: string | null, expiresAtMs: number) => ({
		coinType: sui.coinType,
		allowanceId,
		capId: id('c'),
		// The helpers below judge expiry at their own nowMs.
		status: spender == null ? ('ended' as const) : ('active' as const),
		spender,
		stakeLimit: null,
		spent: 0n,
		expiresAtMs,
		name: spender ?? 'ended',
		openingDigest: 'digest',
	});
	const phone = id('a');
	const all = [
		allowance(id('1'), phone, 2_000),
		allowance(id('2'), null, 2_000),
		allowance(id('3'), id('b'), 500),
		allowance(id('4'), sessionAddress, 2_000),
	];

	it('revokes ended, expired and replaced sessions only', () => {
		expect(
			allowancesToRevoke({ allowances: all, current: sessionAddress, nowMs: 1_000 }).map(
				({ allowanceId }) => allowanceId,
			),
		).toStrictEqual([id('2'), id('3'), id('4')]);
	});

	it('lists the live sessions of other devices', () => {
		expect(
			otherLiveSessions({ allowances: all, current: sessionAddress, nowMs: 1_000 }),
		).toStrictEqual([{ address: phone, name: phone, expiresAtMs: 2_000, allowances: [all[0]] }]);
	});
});
