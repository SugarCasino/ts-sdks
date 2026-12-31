// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { rm } from 'node:fs/promises';
import { normalizeSuiAddress, SUI_TYPE_ARG } from '@mysten/sui/utils';
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';
import * as runtime from '../../../src/runtime/index.js';
import {
	buildCoinflipTransactionTool,
	closePlaySessionTool,
	endPlaySessionTool,
	getPlaySessionTool,
	openPlaySessionTool,
	pausePlaySessionTool,
	resumePlaySessionTool,
} from '../../../src/tools/handlers/index.js';
import type { ToolTextResult } from '../../../src/tools/types.js';
import * as credentials from '../../../src/wallet/credentials.js';
import * as wallet from '../../../src/wallet/index.js';
import {
	createPlaySessionSigner,
	loadPlaySessionSigners,
} from '../../../src/wallet/play-session-keys.js';
import { mockOfflineBuild, resolvedPackage } from '../../offline-build.js';
import { testHome } from '../../system-mocks.js';

/** The configured SUI coin: a test coin on testnet. */
const SUI = runtime.createSugarClient({ network: 'testnet' }).config.sdk.coins.sui.coinType;
const owner = normalizeSuiAddress('0xa');
const playSessionPackage = normalizeSuiAddress('0x51');
const termsId = normalizeSuiAddress('0x52');
const hourMs = 3_600_000;
const keyScope = { network: 'testnet', owner } as const;

/** `key` names the session key, as the opening does, whatever the spender is now. */
function allowance(
	spender: string | null,
	id: string,
	{ expiresAtMs = Date.now() + hourMs, key = spender ?? normalizeSuiAddress('0xd') } = {},
) {
	return {
		coinType: SUI,
		capId: normalizeSuiAddress(`0xc${id}`),
		allowanceId: normalizeSuiAddress(`0xa${id}`),
		status:
			expiresAtMs <= Date.now()
				? ('expired' as const)
				: spender == null
					? ('paused' as const)
					: ('active' as const),
		spender,
		stakeLimit: 5_000_000_000n,
		spent: 1_500_000_000n,
		expiresAtMs,
		name: `${key.slice(2)}00112233445566778899aabbccddeeff`,
		openingDigest: `opening-${key}`,
	};
}

/** The key of an earlier opening on this device. */
const createSigner = () =>
	createPlaySessionSigner({ ...keyScope, isUnused: () => Promise.resolve(false) });

/** A client with the play session ids configured, a paired wallet and builds that stay offline. */
function setup() {
	const bundle = runtime.createSugarClient({
		network: 'testnet',
		config: {
			packageIds: { playSession: playSessionPackage },
			objectIds: { playSessionRegistry: normalizeSuiAddress('0x53') },
		},
	});
	vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
	vi.spyOn(bundle.client.core.mvr, 'resolvePackage').mockResolvedValue({
		package: resolvedPackage,
	});
	mockOfflineBuild();
	const submit = vi
		.spyOn(runtime, 'executeSessionTransaction')
		.mockResolvedValue({ address: owner, digest: 'offline', status: 'success' });
	return { bundle, submit, sugar: bundle.client.sugar };
}

type Sugar = ReturnType<typeof setup>['sugar'];
type TestAllowance = Awaited<ReturnType<Sugar['getPlaySessionAllowances']>>[number];

/** The owner's allowances on chain; `getPlaySession` finds the session of a key among them. */
function mockAllowances(sugar: Sugar, allowances: Array<TestAllowance>) {
	vi.spyOn(sugar, 'getPlaySessionAllowances').mockResolvedValue(allowances);
	return vi.spyOn(sugar, 'getPlaySession').mockImplementation(({ session }) => {
		const own = allowances.filter(({ name }) => name.startsWith(session.slice(2)));
		const [first] = own;
		return Promise.resolve(
			first == null
				? null
				: { termsId, allowances: own, expiresAtMs: first.expiresAtMs, name: first.name },
		);
	});
}

/** SUI held by every address. */
function mockGas({ client }: ReturnType<typeof setup>['bundle'], balance: string) {
	vi.spyOn(client.core, 'getBalance').mockResolvedValue({
		balance: { coinType: SUI_TYPE_ARG, balance, coinBalance: '0', addressBalance: balance },
	});
}

function commandTargets({ structuredContent }: ToolTextResult): Array<string> {
	if (!('summary' in structuredContent)) {
		throw new Error('Expected a transaction summary.');
	}
	return structuredContent.summary.commands.flatMap(({ target }) =>
		target == null ? [] : [target],
	);
}

describe('play session tools', () => {
	beforeEach(async () => {
		await rm(testHome, { force: true, recursive: true });
		vi.spyOn(credentials, 'loadCredentials').mockResolvedValue({
			version: 1,
			defaultNetwork: 'testnet',
			profiles: {
				testnet: {
					address: owner,
					walletType: 'wallet',
					frontendOrigin: 'https://mcp.testnet.sugar.win',
					connectedAt: '2026-01-01T00:00:00Z',
				},
			},
		});
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
	});

	it('opens a session for the paired wallet with a new key and shows what it may do', async () => {
		const { sugar, bundle } = setup();
		const earlier = await createSigner();
		// Another device's live session stays.
		mockAllowances(sugar, [allowance(normalizeSuiAddress('0xd'), '1')]);
		mockGas(bundle, '0');
		const open = vi.spyOn(sugar.tx.playSession, 'open');

		const result = await openPlaySessionTool({
			coins: [{ stakeLimit: 5 }],
			durationHours: 2,
			partner: normalizeSuiAddress('0xe'),
		});

		const signers = await loadPlaySessionSigners(keyScope);
		const session = signers[0]?.toSuiAddress();
		expect(signers.map((signer) => signer.toSuiAddress())).toEqual([
			session,
			earlier.toSuiAddress(),
		]);
		expect(session).not.toBe(earlier.toSuiAddress());
		expect(open).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				owner,
				session,
				coins: [{ coinType: SUI, stakeLimit: 5_000_000_000n }],
				gasFloat: 100_000_000n,
				revoke: [],
			}),
		);
		const expiresAtMs = Number(open.mock.lastCall?.[0].expiresAtMs);
		expect(Math.abs(expiresAtMs - (Date.now() + 2 * hourMs))).toBeLessThan(60_000);
		expect(result.structuredContent).toMatchObject({
			mode: 'build',
			summary: {
				sender: owner,
				playSession: {
					sessionAddress: session,
					coins: [{ coinType: SUI, stakeLimit: '5000000000', stakeLimitDisplay: '5' }],
					expiresAt: new Date(expiresAtMs).toISOString(),
					gasFloatDisplay: '0.1',
					partner: normalizeSuiAddress('0xe'),
				},
			},
		});
		expect(commandTargets(result)).toEqual(
			expect.arrayContaining([
				`${playSessionPackage}::play_session::open_session`,
				`${playSessionPackage}::play_session::authorize_coin`,
				`${playSessionPackage}::play_session::seal_session`,
			]),
		);
	});

	it('replaces the used-up session of this device and clears expired allowances', async () => {
		const { sugar } = setup();
		const session = (await createSigner()).toSuiAddress();
		const earlier = { ...allowance(session, '1'), status: 'limit-reached' as const };
		const paused = allowance(null, '2');
		const expired = allowance(normalizeSuiAddress('0xf'), '3', { expiresAtMs: Date.now() - 1 });
		const live = allowance(normalizeSuiAddress('0xe'), '4');
		mockAllowances(sugar, [earlier, paused, expired, live]);
		const open = vi
			.spyOn(sugar.tx.playSession, 'open')
			.mockReturnValue(sugar.tx.playSession.revoke({ owner, allowances: [earlier] }));

		await openPlaySessionTool({ coins: [{ stakeLimit: '0.5' }] });

		// Another device's paused session stays: that device can resume it.
		expect(open.mock.lastCall?.[0].revoke).toEqual([earlier, expired]);
	});

	// One session per wallet per device: a live or paused one is resumed or closed instead.
	it.each([
		['live', (key: string) => key],
		['paused', () => null],
	])('refuses to open while the session here is %s', async (_, spenderOf) => {
		const { sugar } = setup();
		const key = (await createSigner()).toSuiAddress();
		mockAllowances(sugar, [allowance(spenderOf(key), '1', { key })]);
		const open = vi.spyOn(sugar.tx.playSession, 'open');

		await expect(openPlaySessionTool({ coins: [{ stakeLimit: 1 }] })).rejects.toThrow(
			/already has a play session on this device.*resume_play_session.*close_play_session/u,
		);
		expect(open).not.toHaveBeenCalled();
	});

	it('bounds the gas sent to the session key', async () => {
		const { sugar } = setup();
		mockAllowances(sugar, []);
		await expect(
			openPlaySessionTool({ coins: [{ stakeLimit: 1 }], gasFloat: '1.1' }),
		).rejects.toThrow(/gasFloat must be at most 1 SUI/u);
		await expect(loadPlaySessionSigners(keyScope)).resolves.toEqual([]);
	});

	it('makes room for a new key only by dropping one without a session or gas', async () => {
		const { sugar, bundle } = setup();
		mockAllowances(sugar, []);
		await Promise.all(Array.from({ length: 8 }, createSigner));
		const before = await loadPlaySessionSigners(keyScope);
		mockGas(bundle, '90000000');
		await expect(openPlaySessionTool({ coins: [{ stakeLimit: 1 }] })).rejects.toThrow(
			/too many play session keys/u,
		);

		mockGas(bundle, '0');
		// Any of these openings may still be approved.
		await expect(openPlaySessionTool({ coins: [{ stakeLimit: 1 }] })).rejects.toThrow(
			/wait an hour/u,
		);
		vi.spyOn(Date, 'now').mockReturnValue(Date.now() + hourMs + 60_000);
		await openPlaySessionTool({ coins: [{ stakeLimit: 1 }] });
		const after = await loadPlaySessionSigners(keyScope);
		expect(after.slice(1).map((key) => key.toSuiAddress())).toEqual(
			before.slice(0, -1).map((key) => key.toSuiAddress()),
		);
	});

	it('asks the hosted site to approve an opening and a closing', async () => {
		const { bundle, sugar } = setup();
		mockGas(bundle, '0');
		const bridge = vi.spyOn(wallet, 'createExecutionBridge').mockResolvedValue({
			requestId: 'play-session-test',
			approvalUrl: 'https://mcp.testnet.sugar.win/approval',
		});
		const hosted = { network: 'testnet', webOrigin: 'https://mcp.testnet.sugar.win' };
		const execute = { mode: 'execute', network: 'testnet' } as const;

		mockAllowances(sugar, []);
		await openPlaySessionTool({ ...execute, coins: [{ stakeLimit: 1 }] });
		expect(bridge).toHaveBeenLastCalledWith(expect.objectContaining(hosted));

		const [signer] = await loadPlaySessionSigners(keyScope);
		assert(signer);
		mockAllowances(sugar, [allowance(signer.toSuiAddress(), '1')]);
		await closePlaySessionTool(execute);
		expect(bridge).toHaveBeenCalledTimes(2);
		expect(bridge).toHaveBeenLastCalledWith(expect.objectContaining(hosted));
	});

	it.each([
		['build', { providerUrl: 'https://other-provider.example' }],
		['dry-run', { config: { packageIds: { playSession: playSessionPackage } } }],
		['execute', { providerUrl: 'https://other-provider.example' }],
	] as const)('opens in %s mode only with the trusted configuration', async (mode, overrides) => {
		setup();
		await expect(
			openPlaySessionTool({ mode, coins: [{ stakeLimit: 1 }], ...overrides }),
		).rejects.toThrow(
			new TypeError(
				'A play session opens with the trusted Sugar SDK configuration and network provider. Remove config and providerUrl.',
			),
		);
		await expect(loadPlaySessionSigners(keyScope)).resolves.toEqual([]);
	});

	it('signs a bet with the key of the live session for the paired wallet', async () => {
		const { sugar, submit } = setup();
		const session = (await createSigner()).toSuiAddress();
		// The key of an opening the wallet never approved.
		await createSigner();
		const find = mockAllowances(sugar, [allowance(session, '1')]);

		const result = await buildCoinflipTransactionTool({
			mode: 'execute',
			executionWallet: 'play-session',
			network: 'testnet',
			side: 'heads',
			stake: 1,
		});

		expect(find).toHaveBeenCalledExactlyOnceWith({ owner, session });
		expect(result.structuredContent).toMatchObject({
			summary: { sender: session },
			execution: { wallet: 'play-session', digest: 'offline' },
		});
		expect(commandTargets(result)).toEqual([
			`${playSessionPackage}::play_session::stake`,
			`${resolvedPackage}::coinflip::play_with_session`,
		]);
		expect(submit.mock.lastCall?.[0].signer.toSuiAddress()).toBe(session);
	});

	it('refuses a bet for another owner, without a session or once it cannot stake', async () => {
		const { sugar } = setup();
		const bet = { executionWallet: 'play-session', side: 'heads', stake: 1 } as const;
		await expect(
			buildCoinflipTransactionTool({ ...bet, owner: normalizeSuiAddress('0xb') }),
		).rejects.toThrow(/owner must match the paired wallet/u);

		const key = (await createSigner()).toSuiAddress();
		// Another device's session is not this key's to use.
		mockAllowances(sugar, [allowance(normalizeSuiAddress('0xd'), '1')]);
		await expect(buildCoinflipTransactionTool(bet)).rejects.toThrow(/No play session is open/u);
		mockAllowances(sugar, [allowance(key, '1', { expiresAtMs: Date.now() - 1 })]);
		await expect(buildCoinflipTransactionTool(bet)).rejects.toThrow(/has expired/u);
		mockAllowances(sugar, [{ ...allowance(key, '1'), status: 'limit-reached' }]);
		await expect(buildCoinflipTransactionTool(bet)).rejects.toThrow(/used up its stake limits/u);
		mockAllowances(sugar, [allowance(null, '1', { key })]);
		await expect(buildCoinflipTransactionTool(bet)).rejects.toThrow(
			/is paused.*resume_play_session/u,
		);
	});

	it('reports the session of this device with its gas, and the other sessions', async () => {
		const { sugar, bundle } = setup();
		const session = (await createSigner()).toSuiAddress();
		const other = allowance(normalizeSuiAddress('0xd'), '2');
		mockAllowances(sugar, [allowance(session, '1'), other]);
		mockGas(bundle, '90000000');

		const { structuredContent } = await getPlaySessionTool({});

		expect(structuredContent).toMatchObject({
			playSession: {
				status: 'active',
				owner,
				sessionAddress: session,
				gasBalanceDisplay: '0.09',
				allowances: [
					{ coinType: SUI, stakeLimit: '5000000000', stakeLimitDisplay: '5', spentDisplay: '1.5' },
				],
				otherSessions: [
					{
						openingDigest: other.openingDigest,
						status: 'active',
						allowances: [{ allowanceId: other.allowanceId }],
					},
				],
			},
		});
		// Structured content is sent as JSON, which has no bigint.
		expect(() => JSON.stringify(structuredContent)).not.toThrow();
	});

	it('lists and closes a session whose key is not on this device', async () => {
		const { sugar } = setup();
		const other = allowance(null, '2');
		mockAllowances(sugar, [other]);
		await expect(getPlaySessionTool({})).resolves.toMatchObject({
			structuredContent: {
				playSession: {
					status: 'closed',
					otherSessions: [{ openingDigest: other.openingDigest, status: 'paused' }],
				},
			},
		});
		const revoke = vi.spyOn(sugar.tx.playSession, 'revoke');
		await expect(closePlaySessionTool({})).rejects.toThrow(/get_play_session/u);
		await expect(closePlaySessionTool({ openingDigest: 'unknown' })).rejects.toThrow(
			/no play session opened by unknown/u,
		);
		await closePlaySessionTool({ openingDigest: other.openingDigest });
		expect(revoke).toHaveBeenCalledExactlyOnceWith({ owner, allowances: [other] });
	});

	// Audit L4: a used-up session must not read as active. One coin left to stake keeps it active.
	it.each([
		['limit-reached', ['limit-reached', 'limit-reached']],
		['paused', ['limit-reached', 'paused']],
		['active', ['paused', 'limit-reached', 'active']],
	] as const)('reports a session as %s', async (status, statuses) => {
		const { sugar, bundle } = setup();
		const session = (await createSigner()).toSuiAddress();
		mockAllowances(
			sugar,
			statuses.map((each, index) => ({ ...allowance(session, String(index)), status: each })),
		);
		mockGas(bundle, '0');

		await expect(getPlaySessionTool({})).resolves.toMatchObject({
			structuredContent: { playSession: { status } },
		});
	});

	it('pauses the session with its key and returns the gas of every local key', async () => {
		const { sugar, submit, bundle } = setup();
		mockGas(bundle, '0');
		mockAllowances(sugar, []);
		await expect(endPlaySessionTool({})).rejects.toThrow(/No play session is open/u);

		// Closed from the wallet, with gas left on its key.
		const closed = (await createSigner()).toSuiAddress();
		const session = (await createSigner()).toSuiAddress();
		const held = allowance(session, '1');
		mockAllowances(sugar, [held]);
		mockGas(bundle, '90000000');
		const end = vi.spyOn(sugar.tx.playSession, 'end');

		await expect(endPlaySessionTool({ network: 'testnet' })).resolves.toMatchObject({
			structuredContent: {
				playSession: {
					status: 'paused',
					owner,
					digest: 'offline',
					refunds: [{ digest: 'offline' }],
				},
			},
		});
		const gasBudget = 20_000_000n;
		expect(end.mock.calls).toEqual([
			[{ session, termsId, allowances: [held], refund: { owner }, gasBudget }],
			[{ session: closed, termsId: '', allowances: [], refund: { owner }, gasBudget }],
		]);
		expect(submit.mock.calls.map(([{ signer }]) => signer.toSuiAddress())).toEqual([
			session,
			closed,
		]);
	});

	it('reports the pause when returning the gas of another key fails', async () => {
		const { sugar, submit, bundle } = setup();
		const closed = (await createSigner()).toSuiAddress();
		const session = (await createSigner()).toSuiAddress();
		mockAllowances(sugar, [allowance(session, '1')]);
		mockGas(bundle, '90000000');
		submit
			.mockResolvedValueOnce({ address: session, digest: 'pause', status: 'success' })
			.mockRejectedValueOnce(new Error('network down'));

		await expect(endPlaySessionTool({})).resolves.toMatchObject({
			structuredContent: {
				playSession: {
					status: 'paused',
					digest: 'pause',
					refunds: [{ address: closed, status: 'failed', error: 'network down' }],
				},
			},
		});
	});

	it.each([
		{ status: 'paused', gas: '0', submits: 0 },
		{ status: 'paused', gas: '90000000', submits: 1 },
		{ status: 'expired', gas: '0', submits: 1 },
	] as const)(
		'ends a $status session holding $gas MIST with $submits submissions',
		async ({ status, gas, submits }) => {
			const { sugar, submit, bundle } = setup();
			const key = (await createSigner()).toSuiAddress();
			const held = {
				paused: allowance(null, '1', { key }),
				expired: allowance(key, '1', { expiresAtMs: Date.now() - 1 }),
			};
			mockAllowances(sugar, [held[status]]);
			mockGas(bundle, gas);

			await expect(endPlaySessionTool({})).resolves.toMatchObject({
				structuredContent: { playSession: { status } },
			});
			expect(submit).toHaveBeenCalledTimes(submits);
		},
	);

	it('pauses, resumes and closes the session from the paired wallet', async () => {
		const { bundle, sugar } = setup();
		const key = (await createSigner()).toSuiAddress();
		const live = allowance(key, '1');
		const paused = allowance(null, '2', { key });
		const exhausted = {
			...allowance(null, '3', { key }),
			status: 'limit-reached' as const,
			spent: 5_000_000_000n,
		};
		mockAllowances(sugar, [live, paused, exhausted]);
		const aliases = { address: key, enabled: false, aliases: [key], objectId: key };
		const aliased = vi
			.spyOn(bundle.client.core, 'getAddressAliases')
			.mockResolvedValue({ addressAliases: { ...aliases, enabled: true } });
		const pause = vi.spyOn(sugar.tx.playSession, 'pause');
		const resume = vi.spyOn(sugar.tx.playSession, 'resume');
		const revoke = vi.spyOn(sugar.tx.playSession, 'revoke');

		const paying = await pausePlaySessionTool({});
		expect(pause).toHaveBeenCalledExactlyOnceWith({ owner, termsId, allowances: [live] });
		expect(paying.structuredContent).toMatchObject({ mode: 'build', summary: { sender: owner } });
		expect(commandTargets(paying)).toEqual([`${playSessionPackage}::play_session::pause_session`]);

		await expect(resumePlaySessionTool({})).rejects.toThrow(/Another key may sign/u);
		expect(aliased).toHaveBeenCalledExactlyOnceWith({ address: key });
		aliased.mockResolvedValue({ addressAliases: aliases });
		const resuming = await resumePlaySessionTool({ mode: 'build' });
		expect(resume).toHaveBeenCalledExactlyOnceWith({ owner, termsId, allowances: [paused] });
		expect(commandTargets(resuming)).toEqual([
			`${playSessionPackage}::play_session::resume_session`,
		]);

		await closePlaySessionTool({});
		expect(revoke).toHaveBeenCalledExactlyOnceWith({
			owner,
			allowances: [live, paused, exhausted],
		});

		mockAllowances(sugar, [paused]);
		await expect(pausePlaySessionTool({})).rejects.toThrow(/nothing to pause/u);
		await expect(
			resumePlaySessionTool({ mode: 'execute', config: { packageIds: {} } }),
		).rejects.toThrow(/trusted Sugar SDK configuration/u);
	});
});
