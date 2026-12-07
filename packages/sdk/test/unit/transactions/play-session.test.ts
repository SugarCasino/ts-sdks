// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { bcs } from '@mysten/sui/bcs';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, normalizeStructTag, normalizeSuiAddress } from '@mysten/sui/utils';
import { describe, expect, it, vi } from 'vitest';
import { buildCoinflipTransaction } from '../../../src/transactions/coinflip.js';
import { buildKenoTransaction } from '../../../src/transactions/keno.js';
import {
	buildEndPlaySessionTransaction,
	buildOpenPlaySessionTransaction,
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
const SUI = normalizeStructTag('0x2::sui::SUI');
const CONFIG = {
	...TEST_CONFIG,
	packageIds: {
		...TEST_CONFIG.packageIds,
		playSession: PLAY_SESSION,
		playSessionOriginal: PLAY_SESSION_ORIGINAL,
	},
	objectIds: { ...TEST_CONFIG.objectIds, playSessionRegistry: REGISTRY },
};
const SESSION = { address: SESSION_KEY, termsId: TERMS, allowanceId: ALLOWANCE };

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

const framework = (name: string) => `${normalizeSuiAddress('0x2')}::${name}`;
const playSession = (fn: string) => `${PLAY_SESSION}::play_session::${fn}`;

describe('play session opening', () => {
	it('revokes, opens, authorizes each coin and seals in one owner transaction', () => {
		const tx = buildOpenPlaySessionTransaction({
			owner: OWNER,
			session: SESSION_KEY,
			coins: [{ coinType: SUI, stakeLimit: 1_000n, deposit: 5_000n }],
			expiresAtMs: 1_900_000_000_000n,
			revoke: [{ coinType: SUI, capId: address('e'), allowanceId: address('f') }],
			gasFloat: 500n,
			partner: address('9'),
			config: CONFIG,
		});
		const data = tx.getData();

		expect(data.sender).toBe(OWNER);
		expect(commandNames(tx)).toEqual([
			framework('allowance::revoke'),
			playSession('open_session'),
			`${normalizeSuiAddress('0x1')}::option::none`,
			framework('allowance::propose_for_app'),
			playSession('authorize_coin'),
			playSession('seal_session'),
			'$Intent',
			framework('coin::send_funds'),
			'$Intent',
			framework('coin::send_funds'),
		]);
		// The allowance is bound to SugarPlay of the package version that defined it.
		expect(getMoveCall(data, 3).typeArguments).toEqual([
			normalizeStructTag(`0x2::balance::Balance<${SUI}>`),
			normalizeStructTag(`${PLAY_SESSION_ORIGINAL}::play_session::SugarPlay`),
		]);
		// The partner is pinned in the terms.
		const openSession = getMoveCall(data, 1);
		expect(bcs.vector(bcs.string()).parse(pureBytes(tx, openSession.arguments[2]))).toEqual([
			'partner',
		]);
		const propose = getMoveCall(data, 3);
		expect(bcs.option(bcs.u256()).parse(pureBytes(tx, propose.arguments[2]))).toBe('1000');
		expect(bcs.option(bcs.u64()).parse(pureBytes(tx, propose.arguments[4]))).toBe('1900000000000');
		// The deposit goes to the owner's address balance and the gas float to the session key.
		expect(bcs.Address.parse(pureBytes(tx, getMoveCall(data, 7).arguments[1]))).toBe(OWNER);
		expect(bcs.Address.parse(pureBytes(tx, getMoveCall(data, 9).arguments[1]))).toBe(SESSION_KEY);
	});

	it('adds a rate limit that never binds, and no limit, when the session has no expiry', () => {
		const tx = buildOpenPlaySessionTransaction({
			owner: OWNER,
			session: SESSION_KEY,
			coins: [{ coinType: SUI }],
			config: CONFIG,
		});
		const data = tx.getData();

		expect(commandNames(tx)).toEqual([
			playSession('open_session'),
			framework('allowance::periodic_rate_limit'),
			`${normalizeSuiAddress('0x1')}::option::some`,
			framework('allowance::propose_for_app'),
			playSession('authorize_coin'),
			playSession('seal_session'),
		]);
		const propose = getMoveCall(data, 3);
		expect(bcs.option(bcs.u256()).parse(pureBytes(tx, propose.arguments[2]))).toBe(
			((1n << 256n) - 1n).toString(),
		);
		expect(bcs.option(bcs.u64()).parse(pureBytes(tx, propose.arguments[4]))).toBeNull();
	});

	it('rejects a missing config, no coin, a repeated coin and a zero stake limit', () => {
		const open = (options: Partial<Parameters<typeof buildOpenPlaySessionTransaction>[0]>) => () =>
			buildOpenPlaySessionTransaction({
				owner: OWNER,
				session: SESSION_KEY,
				coins: [{ coinType: SUI }],
				config: CONFIG,
				...options,
			});

		expect(open({ config: TEST_CONFIG })).toThrow(TypeError);
		expect(open({ coins: [] })).toThrow(TypeError);
		expect(open({ coins: [{ coinType: SUI }, { coinType: '0x2::sui::SUI' }] })).toThrow(TypeError);
		expect(open({ coins: [{ coinType: SUI, stakeLimit: 0 }] })).toThrow(RangeError);
	});
});

describe('play session bets', () => {
	it('signs with the session key, stakes through the allowance and calls play_with_session', () => {
		const tx = buildCoinflipTransaction({
			owner: OWNER,
			coinType: SUI,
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

	it('uses a zero stake for a free-bet-only bet', () => {
		const tx = buildKenoTransaction({
			owner: OWNER,
			coinType: SUI,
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
				coinType: SUI,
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
			coinType: SUI,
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
});

describe('play session end and revocation', () => {
	it('ends each allowance and refunds the owner from the session key', () => {
		const tx = buildEndPlaySessionTransaction({
			session: SESSION_KEY,
			termsId: TERMS,
			allowances: [{ coinType: SUI, allowanceId: ALLOWANCE }],
			refund: { owner: OWNER, amount: 100n },
			config: CONFIG,
		});
		const data = tx.getData();

		expect(data.sender).toBe(SESSION_KEY);
		expect(commandNames(tx)).toEqual([
			playSession('end_session'),
			'$Intent',
			framework('coin::send_funds'),
		]);
		expect(bcs.Address.parse(pureBytes(tx, getMoveCall(data, 2).arguments[1]))).toBe(OWNER);
	});

	it('revokes allowances with their caps', () => {
		const tx = buildRevokePlaySessionTransaction({
			owner: OWNER,
			allowances: [{ coinType: SUI, capId: address('e'), allowanceId: ALLOWANCE }],
		});
		const revoke = getMoveCall(tx.getData(), 0);

		expect(commandNames(tx)).toEqual([framework('allowance::revoke')]);
		expect(revoke.typeArguments).toEqual([normalizeStructTag(`0x2::balance::Balance<${SUI}>`)]);
	});
});
