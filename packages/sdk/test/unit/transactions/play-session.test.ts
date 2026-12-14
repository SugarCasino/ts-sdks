// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs } from '@mysten/sui/bcs';
import type { ClientWithCoreApi } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';
import {
	fromBase64,
	MOVE_STDLIB_ADDRESS,
	normalizeStructTag,
	normalizeSuiAddress,
	SUI_FRAMEWORK_ADDRESS,
	SUI_TYPE_ARG,
} from '@mysten/sui/utils';
import { describe, expect, it, vi } from 'vitest';
import { U256_MAX } from '../../../src/helpers/play-session.js';
import { buildCoinflipTransaction } from '../../../src/transactions/coinflip.js';
import { buildKenoTransaction } from '../../../src/transactions/keno.js';
import {
	buildEndPlaySessionTransaction,
	buildOpenPlaySessionTransaction,
	buildPausePlaySessionTransaction,
	buildResumePlaySessionTransaction,
	buildRevokePlaySessionTransaction,
} from '../../../src/transactions/play-session.js';
import type { SugarPackageIds } from '../../../src/types/index.js';
import { TEST_CONFIG } from '../../utils.js';
import { getMoveCall } from './utils.js';

const address = (fill: string) => normalizeSuiAddress(`0x${fill.repeat(64)}`);
const PLAY_SESSION = address('1');
const PLAY_SESSION_ORIGINAL = address('2');
const REGISTRY = address('3');
const OWNER = address('a');
const SESSION_KEY = address('b');
const TERMS = address('c');
const ALLOWANCE = address('d');
const CONFIG = {
	...TEST_CONFIG,
	packageIds: {
		...TEST_CONFIG.packageIds,
		playSession: PLAY_SESSION,
		playSessionOriginal: PLAY_SESSION_ORIGINAL,
	},
	objectIds: { ...TEST_CONFIG.objectIds, playSessionRegistry: REGISTRY },
};
const GAS_BUDGET = 100_000_000n;

/**
 * A client whose owner holds `coinBalance` in coin objects and `addressBalance` in the address
 * balance.
 */
function balanceClient(coinBalance: bigint, addressBalance = 0n) {
	const getBalance = vi.fn<(options: { owner: string; coinType: string }) => Promise<unknown>>();
	getBalance.mockResolvedValue({
		balance: {
			balance: String(coinBalance + addressBalance),
			coinBalance: String(coinBalance),
			addressBalance: String(addressBalance),
		},
	});
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only getBalance is read.
	return { client: { core: { getBalance } } as unknown as ClientWithCoreApi, getBalance };
}

/** Commands once the async deposits resolved, with coin intents left unresolved. */
async function resolvedCommandNames(tx: Transaction): Promise<Array<string>> {
	await tx.prepareForSerialization({ supportedIntents: ['CoinWithBalance'] });
	return commandNames(tx);
}

const SESSION = {
	address: SESSION_KEY,
	termsId: TERMS,
	allowances: [
		{ coinType: `${SUI_FRAMEWORK_ADDRESS}::coin::COIN`, allowanceId: address('f') },
		{ coinType: SUI_TYPE_ARG, allowanceId: ALLOWANCE },
	],
};

/** `package::module::function` of every Move call, and the kind of every other command. */
function commandNames(tx: Transaction): Array<string> {
	return tx
		.getData()
		.commands.map((command) =>
			command.$kind === 'MoveCall'
				? `${command.MoveCall.package}::${command.MoveCall.module}::${command.MoveCall.function}`
				: command.$kind,
		);
}

function pureBytes(
	tx: Transaction,
	argument: ReturnType<typeof getMoveCall>['arguments'][number] | undefined,
): Uint8Array {
	const input = argument?.$kind === 'Input' ? tx.getData().inputs[argument.Input] : undefined;
	if (input?.$kind !== 'Pure') {
		throw new Error('Expected a pure input.');
	}
	return fromBase64(input.Pure.bytes);
}

const framework = (name: string) => `${SUI_FRAMEWORK_ADDRESS}::${name}`;
const playSession = (fn: string) => `${PLAY_SESSION}::play_session::${fn}`;

/** The allowance name of every proposal of the opening `tx`. */
function proposedNames(tx: Transaction): Array<string> {
	return tx
		.getData()
		.commands.flatMap((command, index) =>
			command.MoveCall?.function === 'propose_for_app'
				? [bcs.string().parse(pureBytes(tx, getMoveCall(tx.getData(), index).arguments[0]))]
				: [],
		);
}

const open = (options: Partial<Parameters<typeof buildOpenPlaySessionTransaction>[0]>) => () =>
	buildOpenPlaySessionTransaction({
		client: balanceClient(0n).client,
		owner: OWNER,
		session: SESSION_KEY,
		coins: [{ coinType: SUI_TYPE_ARG }],
		config: CONFIG,
		...options,
	});

describe('play session opening', () => {
	it('revokes, opens, authorizes each coin and seals in one owner transaction', () => {
		vi.spyOn(Date, 'now').mockReturnValue(1_899_000_000_000);
		const tx = buildOpenPlaySessionTransaction({
			client: balanceClient(0n).client,
			owner: OWNER,
			session: SESSION_KEY,
			coins: [{ coinType: SUI_TYPE_ARG, stakeLimit: 1_000n, deposit: 5_000n }],
			expiresAtMs: 1_900_000_000_000n,
			revoke: [{ coinType: SUI_TYPE_ARG, capId: address('e'), allowanceId: address('f') }],
			gasFloat: 500n,
			partner: address('9'),
			allowanceName: `${SESSION_KEY.slice(2)}-iPhone`,
			config: CONFIG,
		});
		const data = tx.getData();

		expect(data.sender).toBe(OWNER);
		expect(commandNames(tx)).toEqual([
			framework('allowance::revoke'),
			playSession('open_session'),
			`${MOVE_STDLIB_ADDRESS}::option::none`,
			framework('allowance::propose_for_app'),
			playSession('authorize_coin'),
			playSession('seal_session'),
			'$Intent',
			framework('balance::send_funds'),
			'$Intent',
			framework('balance::send_funds'),
		]);
		// The allowance is bound to SugarPlay of the package version that defined it.
		expect(getMoveCall(data, 3).typeArguments).toEqual([
			normalizeStructTag(`${SUI_FRAMEWORK_ADDRESS}::balance::Balance<${SUI_TYPE_ARG}>`),
			normalizeStructTag(`${PLAY_SESSION_ORIGINAL}::play_session::SugarPlay`),
		]);
		// The allowance name binds the terms to this opening's allowances; the partner is pinned.
		const openSession = getMoveCall(data, 1);
		expect(bcs.string().parse(pureBytes(tx, openSession.arguments[2]))).toBe(
			`${SESSION_KEY.slice(2)}-iPhone`,
		);
		expect(bcs.vector(bcs.string()).parse(pureBytes(tx, openSession.arguments[3]))).toEqual([
			'partner',
		]);
		const propose = getMoveCall(data, 3);
		expect(bcs.string().parse(pureBytes(tx, propose.arguments[0]))).toBe(
			`${SESSION_KEY.slice(2)}-iPhone`,
		);
		expect(bcs.option(bcs.u256()).parse(pureBytes(tx, propose.arguments[2]))).toBe('1000');
		expect(bcs.option(bcs.u64()).parse(pureBytes(tx, propose.arguments[4]))).toBe('1900000000000');
		// The deposit goes to the owner's address balance and the gas float to the session key.
		expect(bcs.Address.parse(pureBytes(tx, getMoveCall(data, 7).arguments[1]))).toBe(OWNER);
		expect(bcs.Address.parse(pureBytes(tx, getMoveCall(data, 9).arguments[1]))).toBe(SESSION_KEY);
		vi.restoreAllMocks();
	});

	// A session always ends: without expiresAtMs it lasts 30 days, and the stake limit defaults to none.
	it('expires after 30 days, has no stake limit and a random allowance name by default', async () => {
		vi.spyOn(Date, 'now').mockReturnValue(1_000);
		const tx = buildOpenPlaySessionTransaction({
			client: balanceClient(0n).client,
			owner: OWNER,
			session: SESSION_KEY,
			coins: [{ coinType: SUI_TYPE_ARG }],
			config: CONFIG,
		});

		// Without coin objects, nothing moves to the address balance.
		expect(await resolvedCommandNames(tx)).toEqual([
			playSession('open_session'),
			`${MOVE_STDLIB_ADDRESS}::option::none`,
			framework('allowance::propose_for_app'),
			playSession('authorize_coin'),
			playSession('seal_session'),
		]);
		const data = tx.getData();
		const propose = getMoveCall(data, 2);
		const name = bcs.string().parse(pureBytes(tx, propose.arguments[0]));
		expect(name.slice(0, 64)).toBe(SESSION_KEY.slice(2));
		expect(name.slice(64)).toMatch(/^[0-9a-f]{32}$/u);
		expect(bcs.string().parse(pureBytes(tx, getMoveCall(data, 0).arguments[2]))).toBe(name);
		expect(bcs.option(bcs.u256()).parse(pureBytes(tx, propose.arguments[2]))).toBe(
			U256_MAX.toString(),
		);
		expect(bcs.option(bcs.u64()).parse(pureBytes(tx, propose.arguments[4]))).toBe(
			(1_000 + 30 * 86_400_000).toString(),
		);
		vi.restoreAllMocks();
	});

	it('moves coin objects to the address balance by default, keeping SUI for gas', async () => {
		const USDC = CONFIG.coins.usdc.coinType;
		const { client, getBalance } = balanceClient(10_000_000_000n, 2_000n);
		const tx = buildOpenPlaySessionTransaction({
			client,
			owner: OWNER,
			session: SESSION_KEY,
			coins: [{ coinType: SUI_TYPE_ARG }, { coinType: USDC }],
			gasFloat: 500n,
			gasBudget: GAS_BUDGET,
			config: CONFIG,
		});
		const names = await resolvedCommandNames(tx);
		const data = tx.getData();

		expect(getBalance.mock.calls.map(([options]) => options.coinType)).toEqual([
			normalizeStructTag(SUI_TYPE_ARG),
			USDC,
		]);
		expect(names.slice(-6)).toEqual([
			'$Intent',
			framework('balance::send_funds'),
			'$Intent',
			framework('balance::send_funds'),
			'$Intent',
			framework('balance::send_funds'),
		]);
		const amounts = data.commands
			.filter((command) => command.$Intent?.name === 'CoinWithBalance')
			.map((command) => command.$Intent?.data['balance']);
		// The address balance plus the coin objects, minus the gas budget and float for SUI.
		expect(amounts).toEqual([
			2_000n + 10_000_000_000n - GAS_BUDGET - 500n,
			2_000n + 10_000_000_000n,
			500n,
		]);
	});

	it('rejects a missing config, no coin, a repeated coin and a zero stake limit', () => {
		expect(open({ config: TEST_CONFIG })).toThrow(TypeError);
		expect(open({ coins: [] })).toThrow(TypeError);
		// The short form of the same coin type is still a repeat.
		expect(open({ coins: [{ coinType: SUI_TYPE_ARG }, { coinType: '0x2::sui::SUI' }] })).toThrow(
			TypeError,
		);
		expect(open({ coins: [{ coinType: SUI_TYPE_ARG, stakeLimit: 0 }] })).toThrow(RangeError);
	});

	// Audit H2: an allowance in a coin Sugar does not support can never stake.
	it('rejects a coin outside the configured coins', () => {
		expect(open({ coins: [{ coinType: `${address('7')}::usdc::USDC` }] })).toThrow(RangeError);
	});

	it('moves nothing to the address balance with a zero deposit', async () => {
		const tx = open({
			client: balanceClient(10_000_000_000n).client,
			coins: [{ coinType: SUI_TYPE_ARG, deposit: 0 }],
		})();
		expect(await resolvedCommandNames(tx)).not.toContain(framework('balance::send_funds'));
	});

	// Audit M6: play_session aborts a pinned key outside [a-z0-9_], such as one holding NUL.
	it.each(['Casino', 'a\u0000b', 'a-b', 'k'.repeat(65)])('rejects the pinned key %j', (key) => {
		expect(open({ metadata: { [key]: 'x' } })).toThrow(TypeError);
	});

	// Audit M2: play_session marks every session bet with this key, so it cannot be pinned.
	it('rejects the reserved play_session key', () => {
		expect(open({ metadata: { play_session: '1' } })).toThrow('reserved');
	});

	it('accepts a pinned key of a-z, 0-9 and _', () => {
		expect(open({ metadata: { casino_2: 'x' } })).not.toThrow();
	});

	// Audit H3: play_session aborts an allowance without expiry or expiring more than 90 days ahead.
	it('gives every coin of one opening the same allowance name, and each opening its own', () => {
		const coins = [{ coinType: SUI_TYPE_ARG }, { coinType: CONFIG.coins.usdc.coinType }];
		const first = proposedNames(open({ coins })());
		const second = proposedNames(open({ coins })());

		expect(first).toHaveLength(2);
		expect(new Set(first).size).toBe(1);
		expect(second[0]).not.toBe(first[0]);
	});

	it.each(['', 'Sugar old', OWNER.slice(2), SESSION_KEY, SESSION_KEY.slice(2) + 'é'.repeat(33)])(
		'rejects a wrong prefix or oversized name %s',
		(allowanceName) => {
			expect(open({ allowanceName })).toThrow(RangeError);
		},
	);

	it('accepts names at 64 and 128 bytes and normalizes short addresses', () => {
		const prefix = normalizeSuiAddress('0x4').slice(2);
		expect(open({ session: '0x4', allowanceName: prefix })).not.toThrow();
		expect(open({ session: '0x4', allowanceName: prefix + 'é'.repeat(32) })).not.toThrow();
		expect(
			proposedNames(
				open({ session: '0x4', coins: [{ coinType: SUI_TYPE_ARG, deposit: 0n }] })(),
			)[0]?.slice(0, 64),
		).toBe(prefix);
	});

	it('counts pinned metadata after encoding and adding the partner', () => {
		const metadata = Object.fromEntries(
			Array.from({ length: 8 }, (_, i) => ['k' + i, 'é'.repeat(32)]),
		);
		expect(open({ metadata })).not.toThrow();
		expect(open({ metadata, partner: address('9') })).toThrow(RangeError);
		expect(open({ metadata: { note: 'é'.repeat(32) + 'z' } })).toThrow(RangeError);
		expect(open({ metadata: { note: new Uint8Array(65) } })).toThrow(RangeError);
	});

	it('rejects an expiry in the past or more than 90 days ahead', () => {
		vi.spyOn(Date, 'now').mockReturnValue(1_000);
		expect(open({ expiresAtMs: 1_000 })).toThrow(RangeError);
		expect(open({ expiresAtMs: 1_000 + 90 * 86_400_000 + 1 })).toThrow('within 90 days');
		expect(open({ expiresAtMs: 1_000 + 90 * 86_400_000 })).not.toThrow();
		vi.restoreAllMocks();
	});
});

describe('play session bets', () => {
	it('signs with the session key, stakes through the allowance and calls play_with_session', () => {
		const tx = buildCoinflipTransaction({
			owner: OWNER,
			coinType: SUI_TYPE_ARG,
			stake: 1_000n,
			side: 'tails',
			metadata: { suigar_round_nonce: 'n' },
			session: SESSION,
			partner: address('9'),
			config: CONFIG,
		});
		const data = tx.getData();

		expect(data.sender).toBe(SESSION_KEY);
		expect(commandNames(tx)).toEqual([
			playSession('stake'),
			`${CONFIG.packageIds.coinflip}::coinflip::play_with_session`,
		]);
		const withdrawal = data.inputs.find((input) => input.$kind === 'FundsWithdrawal');
		expect(withdrawal?.FundsWithdrawal?.withdrawFrom).toEqual({
			$kind: 'SenderAllowance',
			SenderAllowance: { funder: OWNER, allowance: ALLOWANCE },
		});
		expect(withdrawal?.FundsWithdrawal?.reservation).toEqual({
			$kind: 'MaxAmountU64',
			MaxAmountU64: '1000',
		});

		const play = getMoveCall(data, 1);
		// house, registry, terms, stake, bet amount, rounds, side, keys, values, price, clock, random
		expect(play.arguments).toHaveLength(12);
		expect(play.arguments[3]).toEqual({ $kind: 'Result', Result: 0 });
		expect(bcs.bool().parse(pureBytes(tx, play.arguments[6]))).toBe(true);
		// Only the bet's own keys: the partner was pinned when the session opened.
		expect(bcs.vector(bcs.string()).parse(pureBytes(tx, play.arguments[7]))).toEqual([
			'suigar_round_nonce',
		]);
	});

	it('rejects a metadata value above 64 encoded bytes, which only session bets limit', () => {
		const bet = (note: string, session?: typeof SESSION) => () =>
			buildCoinflipTransaction({
				owner: OWNER,
				coinType: SUI_TYPE_ARG,
				stake: 1_000n,
				side: 'tails',
				metadata: { note },
				session,
				config: CONFIG,
			});

		expect(bet('é'.repeat(32), SESSION)).not.toThrow();
		expect(bet('é'.repeat(32) + 'z', SESSION)).toThrow(RangeError);
		expect(bet('é'.repeat(32) + 'z')).not.toThrow();
	});

	it('uses a zero stake for a free-bet-only bet', () => {
		const tx = buildKenoTransaction({
			owner: OWNER,
			coinType: SUI_TYPE_ARG,
			stake: 1_000n,
			cashStake: 0,
			configId: 1,
			picks: [1, 2],
			session: SESSION,
			config: CONFIG,
		});
		const data = tx.getData();

		expect(commandNames(tx)).toEqual([
			playSession('stake_none'),
			`${CONFIG.packageIds.keno}::keno::play_with_session`,
		]);
		expect(data.inputs.some((input) => input.$kind === 'FundsWithdrawal')).toBe(false);
		// house, registry, terms, stake, bet amount, rounds, config, picks, keys, values, price, clock, random
		expect(getMoveCall(data, 1).arguments).toHaveLength(13);
	});

	it('rejects a cash stake above the stake, which the session entry would abort', () => {
		expect(() =>
			buildCoinflipTransaction({
				owner: OWNER,
				coinType: SUI_TYPE_ARG,
				stake: 1_000n,
				cashStake: 1_001n,
				side: 'heads',
				session: SESSION,
				config: CONFIG,
			}),
		).toThrow(RangeError);
	});

	it('calls the game by its MVR name without a package override', () => {
		const moveCall = vi.spyOn(Transaction.prototype, 'moveCall');
		const packageIds: SugarPackageIds = { ...CONFIG.packageIds };
		delete packageIds.keno;

		buildKenoTransaction({
			owner: OWNER,
			coinType: SUI_TYPE_ARG,
			stake: 1_000n,
			configId: 1,
			picks: [1],
			session: SESSION,
			config: { ...CONFIG, packageIds },
		});

		// MVR names resolve when the transaction is built, so read the call instead of the data.
		expect(moveCall).toHaveBeenLastCalledWith(
			expect.objectContaining({
				package: '@suigar/keno',
				module: 'keno',
				function: 'play_with_session',
			}),
		);
		moveCall.mockRestore();
	});

	// The bet picks the allowance of its own coin type, and refuses a coin the session cannot stake.
	it('rejects a coin without a session allowance', () => {
		expect(() =>
			buildCoinflipTransaction({
				owner: OWNER,
				coinType: SUI_TYPE_ARG,
				stake: 1_000n,
				side: 'tails',
				session: { ...SESSION, allowances: SESSION.allowances.slice(0, 1) },
				config: CONFIG,
			}),
		).toThrow('The play session has no allowance for');
	});
});

describe('play session pause and resume', () => {
	const allowances = [{ coinType: SUI_TYPE_ARG, allowanceId: ALLOWANCE }];

	it('pauses each allowance from the owner without the registry', () => {
		const tx = buildPausePlaySessionTransaction({
			owner: OWNER,
			termsId: TERMS,
			allowances,
			config: CONFIG,
		});
		const pause = getMoveCall(tx.getData(), 0);

		expect(tx.getData().sender).toBe(OWNER);
		expect(commandNames(tx)).toEqual([playSession('pause_session')]);
		expect(pause.typeArguments).toEqual([normalizeStructTag(SUI_TYPE_ARG)]);
		expect(pause.arguments).toHaveLength(2);
	});

	it('resumes each allowance from the owner with the registry and the clock', () => {
		const tx = buildResumePlaySessionTransaction({
			owner: OWNER,
			termsId: TERMS,
			allowances,
			config: CONFIG,
		});
		const data = tx.getData();

		expect(data.sender).toBe(OWNER);
		expect(commandNames(tx)).toEqual([playSession('resume_session')]);
		expect(getMoveCall(data, 0).arguments).toHaveLength(4);
		// The fourth input is the clock.
		expect(data.inputs.slice(0, 3).map((input) => input.UnresolvedObject?.objectId)).toEqual([
			REGISTRY,
			TERMS,
			ALLOWANCE,
		]);
	});
});

describe('play session end and revocation', () => {
	it('pauses each allowance and refunds the owner from the session key', () => {
		const tx = buildEndPlaySessionTransaction({
			client: balanceClient(0n).client,
			session: SESSION_KEY,
			termsId: TERMS,
			allowances: [{ coinType: SUI_TYPE_ARG, allowanceId: ALLOWANCE }],
			refund: { owner: OWNER, amount: 100n },
			config: CONFIG,
		});
		const data = tx.getData();

		expect(data.sender).toBe(SESSION_KEY);
		expect(commandNames(tx)).toEqual([
			playSession('end_session'),
			'$Intent',
			framework('balance::send_funds'),
		]);
		expect(bcs.Address.parse(pureBytes(tx, getMoveCall(data, 2).arguments[1]))).toBe(OWNER);
	});

	it('refunds all of the session key SUI but the gas budget by default', async () => {
		const { client, getBalance } = balanceClient(0n, 100_000_000n);
		const tx = buildEndPlaySessionTransaction({
			client,
			session: SESSION_KEY,
			termsId: TERMS,
			allowances: [{ coinType: SUI_TYPE_ARG, allowanceId: ALLOWANCE }],
			refund: { owner: OWNER },
			config: CONFIG,
		});
		const names = await resolvedCommandNames(tx);
		const data = tx.getData();

		expect(getBalance).toHaveBeenCalledWith({ owner: SESSION_KEY, coinType: SUI_TYPE_ARG });
		expect(names).toEqual([
			playSession('end_session'),
			'$Intent',
			framework('balance::send_funds'),
		]);
		expect(data.gasData.budget).toBe('20000000');
		expect(data.commands[1]?.$Intent?.data['balance']).toBe(100_000_000n - 20_000_000n);
	});

	it('refunds nothing when the gas budget takes all of the session key SUI', async () => {
		const tx = buildEndPlaySessionTransaction({
			client: balanceClient(0n, 20_000_000n).client,
			session: SESSION_KEY,
			termsId: TERMS,
			allowances: [{ coinType: SUI_TYPE_ARG, allowanceId: ALLOWANCE }],
			refund: { owner: OWNER },
			config: CONFIG,
		});

		expect(await resolvedCommandNames(tx)).toEqual([playSession('end_session')]);
	});

	it('revokes allowances with their caps', () => {
		const tx = buildRevokePlaySessionTransaction({
			owner: OWNER,
			allowances: [{ coinType: SUI_TYPE_ARG, capId: address('e'), allowanceId: ALLOWANCE }],
		});
		const revoke = getMoveCall(tx.getData(), 0);

		expect(commandNames(tx)).toEqual([framework('allowance::revoke')]);
		expect(revoke.typeArguments).toEqual([
			normalizeStructTag(`${SUI_FRAMEWORK_ADDRESS}::balance::Balance<${SUI_TYPE_ARG}>`),
		]);
	});
});
