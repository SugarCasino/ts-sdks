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
const allowances = [
	{
		coinType: sui.coinType,
		allowanceId: ids.allowance,
		capId: ids.cap,
		status: 'active' as const,
		spender: sessionAddress,
		stakeLimit: null,
		spent: 0n,
		expiresAtMs: 1,
		name: 'Sugar 00112233445566778899aabbccddeeff',
		openingDigest: 'opening',
	},
];
const session = { address: sessionAddress, termsId: ids.terms, allowances };
const live: LivePlaySession = {
	owner,
	address: sessionAddress,
	termsId: ids.terms,
	allowances,
	expiresAtMs: 1,
	name: 'Sugar 00112233445566778899aabbccddeeff',
};
const paused: LivePlaySession = {
	...live,
	allowances: allowances.map((allowance) => ({
		...allowance,
		status: 'paused' as const,
		spender: null,
	})),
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
	it.each(['expired', 'limit-reached'] as const)(
		'does not prepare a bet for a %s allowance',
		(status) => {
			const candidate = { ...live, allowances: allowances.map((item) => ({ ...item, status })) };
			expect(findSessionBet({ session: candidate, coinType: sui.coinType })).toBeNull();
		},
	);

	it('returns the session for its coin', () => {
		expect(findSessionBet({ session: live, coinType: sui.coinType })).toStrictEqual({ session });
	});

	it.each([
		['another coin', live, usdc.coinType],
		['a paused session', paused, sui.coinType],
		['no session', null, sui.coinType],
	])('returns null for %s', (_label, candidate, coinType) => {
		expect(findSessionBet({ session: candidate, coinType })).toBeNull();
	});
});

describe('standard bet form', () => {
	it.each([
		{ field: 'configId', message: 'Config is required.' },
		{ field: 'countryId', message: 'Country is required.' },
		{ field: 'shotZoneId', message: 'Shot zone is required.' },
	])('rejects a Soccer form without $field', ({ field, message }) => {
		const form = {
			stake: '1',
			betCount: '',
			configId: '1',
			countryId: '2',
			shotZoneId: '3',
			[field]: '',
		};
		expect(() =>
			buildStandardTransaction({
				client,
				gameId: 'soccer',
				form,
				owner,
				coinDecimals: sui.decimals,
				coinType: sui.coinType,
			}),
		).toThrow(new TypeError(message));
	});
});

describe('standard bet with a play session', () => {
	it('passes the session to createGameBet and previews session-key signing', () => {
		const createGameBet = vi.spyOn(client.sugar.tx, 'createGameBet');
		const { code } = buildStandardTransaction({
			client,
			gameId: 'coinflip',
			form: { stake: '1', betCount: '', side: 'heads' },
			owner,
			coinDecimals: sui.decimals,
			coinType: sui.coinType,
			session,
		});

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
		expect(code).toContain('client.sugar.tx.playSession.resume(');
		expect(code).toContain('client.sugar.tx.playSession.revoke(');
	});
});

// One session per device: an opening keeps the live and paused sessions of other devices.
describe('sessions of other devices', () => {
	const allowance = (
		allowanceId: string,
		spender: string | null,
		expiresAtMs: number,
		openingDigest: string,
	) => ({
		coinType: sui.coinType,
		allowanceId,
		capId: id('c'),
		// The helpers below judge expiry at their own nowMs.
		status: spender == null ? ('paused' as const) : ('active' as const),
		spender,
		stakeLimit: null,
		spent: 0n,
		expiresAtMs,
		name: openingDigest,
		openingDigest,
	});
	const all = [
		allowance(id('1'), id('a'), 2_000, 'phone'),
		allowance(id('2'), null, 2_000, 'tablet'),
		allowance(id('3'), id('b'), 500, 'expired'),
		allowance(id('4'), sessionAddress, 2_000, 'mine'),
	];

	it('revokes expired sessions only', () => {
		expect(
			allowancesToRevoke({ allowances: all, nowMs: 1_000 }).map(({ allowanceId }) => allowanceId),
		).toStrictEqual([id('3')]);
	});

	it('lists the live and paused sessions of other devices', () => {
		expect(otherLiveSessions({ allowances: all, current: 'mine', nowMs: 1_000 })).toStrictEqual([
			{
				openingDigest: 'phone',
				name: 'phone',
				expiresAtMs: 2_000,
				paused: false,
				allowances: [all[0]],
			},
			{
				openingDigest: 'tablet',
				name: 'tablet',
				expiresAtMs: 2_000,
				paused: true,
				allowances: [all[1]],
			},
		]);
	});
});
