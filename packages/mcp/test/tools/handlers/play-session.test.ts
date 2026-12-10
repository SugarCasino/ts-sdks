// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizeSuiAddress } from '@mysten/sui/utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
import * as credentials from '../../../src/wallet/credentials.js';
import {
	loadOrCreatePlaySessionSigner,
	loadPlaySessionSigner,
} from '../../../src/wallet/session-storage.js';
import { mockOfflineBuild, resolvedPackage } from '../../offline-build.js';

const keychain = vi.hoisted(() => new Map<string, string>());

vi.mock('@napi-rs/keyring', () => ({
	Entry: class Entry {
		constructor(
			private readonly service: string,
			private readonly account: string,
		) {}

		getPassword() {
			return keychain.get(`${this.service}:${this.account}`) ?? null;
		}

		setPassword(secret: string) {
			keychain.set(`${this.service}:${this.account}`, secret);
		}
	},
}));

/** The configured SUI coin: a test coin on testnet. */
const SUI = runtime.createSugarClient({ network: 'testnet' }).config.sdk.coins.sui.coinType;
const owner = normalizeSuiAddress('0xa');
const playSessionPackage = normalizeSuiAddress('0x51');
const termsId = normalizeSuiAddress('0x52');
const hourMs = 3_600_000;

function allowance(spender: string | null, id: string, expiresAtMs = Date.now() + hourMs) {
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
		name: 'Sugar 00112233445566778899aabbccddeeff',
		openingDigest: 'opening',
	};
}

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

function commandTargets({ structuredContent }: runtime.ToolTextResult): Array<string> {
	if (!('summary' in structuredContent)) {
		throw new Error('Expected a transaction summary.');
	}
	return structuredContent.summary.commands.flatMap(({ target }) =>
		target == null ? [] : [target],
	);
}

describe('play session tools', () => {
	beforeEach(() => {
		keychain.clear();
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

	it('opens a session for the paired wallet with a key it creates once', async () => {
		const { sugar, bundle } = setup();
		await expect(loadPlaySessionSigner()).resolves.toBeNull();
		const other = allowance(normalizeSuiAddress('0xd'), '1');
		vi.spyOn(sugar, 'getPlaySessionAllowances').mockResolvedValue([other]);
		vi.spyOn(sugar, 'getPlaySession').mockResolvedValue(null);
		vi.spyOn(bundle.client.core, 'getBalance').mockResolvedValue({
			balance: { coinType: SUI, balance: '0', coinBalance: '0', addressBalance: '0' },
		});
		const open = vi.spyOn(sugar.tx.playSession, 'open');

		const result = await openPlaySessionTool({ coins: [{ stakeLimit: 5 }], durationHours: 2 });

		const session = (await loadOrCreatePlaySessionSigner()).toSuiAddress();
		expect(open).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				owner,
				session,
				coins: [{ coinType: SUI, stakeLimit: 5_000_000_000n }],
				gasFloat: 100_000_000n,
				// Another device's live session stays.
				revoke: [],
			}),
		);
		const expiresAtMs = Number(open.mock.lastCall?.[0].expiresAtMs);
		expect(Math.abs(expiresAtMs - (Date.now() + 2 * hourMs))).toBeLessThan(60_000);
		expect(result.structuredContent).toMatchObject({ mode: 'build', summary: { sender: owner } });
		expect(commandTargets(result)).toEqual(
			expect.arrayContaining([
				`${playSessionPackage}::play_session::open_session`,
				`${playSessionPackage}::play_session::authorize_coin`,
				`${playSessionPackage}::play_session::seal_session`,
			]),
		);
	});

	it('replaces the used-up session of its key and clears expired allowances', async () => {
		const { sugar } = setup();
		const session = (await loadOrCreatePlaySessionSigner()).toSuiAddress();
		const earlier = { ...allowance(session, '1'), status: 'limit-reached' as const };
		const paused = allowance(null, '2');
		const expired = allowance(normalizeSuiAddress('0xd'), '3', Date.now() - 1);
		const live = allowance(normalizeSuiAddress('0xe'), '4');
		vi.spyOn(sugar, 'getPlaySessionAllowances').mockResolvedValue([earlier, paused, expired, live]);
		vi.spyOn(sugar, 'getPlaySession').mockResolvedValue({
			termsId,
			allowances: [earlier],
			expiresAtMs: earlier.expiresAtMs,
			name: earlier.name,
		});
		const open = vi
			.spyOn(sugar.tx.playSession, 'open')
			.mockReturnValue(sugar.tx.playSession.revoke({ owner, allowances: [earlier] }));

		await openPlaySessionTool({ coins: [{ stakeLimit: '0.5' }] });

		// Another device's paused session stays: that device can resume it.
		expect(open.mock.lastCall?.[0].revoke).toEqual([earlier, expired]);
	});

	// One session per wallet per device: a live or paused one is resumed or closed instead.
	it.each([
		['live', {}],
		['paused', { spender: null, status: 'paused' }],
	] as const)('refuses to open while the session of its key is %s', async (_, patch) => {
		const { sugar } = setup();
		const session = (await loadOrCreatePlaySessionSigner()).toSuiAddress();
		const own = { ...allowance(session, '1'), ...patch };
		vi.spyOn(sugar, 'getPlaySessionAllowances').mockResolvedValue([own]);
		vi.spyOn(sugar, 'getPlaySession').mockResolvedValue({
			termsId,
			allowances: [own],
			expiresAtMs: own.expiresAtMs,
			name: own.name,
		});
		const open = vi.spyOn(sugar.tx.playSession, 'open');

		await expect(openPlaySessionTool({ coins: [{ stakeLimit: 1 }] })).rejects.toThrow(
			/already has a play session on this device.*resume_play_session.*close_play_session/u,
		);
		expect(open).not.toHaveBeenCalled();
	});

	it('rejects config overrides when the paired wallet is asked to sign', async () => {
		setup();
		await expect(
			openPlaySessionTool({
				mode: 'execute',
				coins: [{ stakeLimit: 1 }],
				config: { packageIds: { playSession: playSessionPackage } },
			}),
		).rejects.toThrow(/trusted Sugar SDK configuration/u);
	});

	it('signs a bet with the session key for the paired wallet', async () => {
		const { sugar, submit } = setup();
		const signer = await loadOrCreatePlaySessionSigner();
		const session = signer.toSuiAddress();
		const find = vi.spyOn(sugar, 'getPlaySession').mockResolvedValue({
			termsId,
			allowances: [allowance(session, '1')],
			expiresAtMs: Date.now() + hourMs,
			name: 'Sugar 00112233445566778899aabbccddeeff',
		});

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

	it('refuses a bet for another owner, without a session or after its expiry', async () => {
		const { sugar } = setup();
		const bet = { executionWallet: 'play-session', side: 'heads', stake: 1 } as const;
		await expect(
			buildCoinflipTransactionTool({ ...bet, owner: normalizeSuiAddress('0xb') }),
		).rejects.toThrow(/owner must match the paired wallet/u);

		const find = vi.spyOn(sugar, 'getPlaySession').mockResolvedValue(null);
		await expect(buildCoinflipTransactionTool(bet)).rejects.toThrow(/No play session is open/u);
		// Without a local key there is no session to look up.
		expect(find).not.toHaveBeenCalled();

		const session = (await loadOrCreatePlaySessionSigner()).toSuiAddress();
		await expect(buildCoinflipTransactionTool(bet)).rejects.toThrow(/No play session is open/u);
		find.mockResolvedValue({
			termsId,
			allowances: [allowance(session, '1')],
			expiresAtMs: Date.now() - 1,
			name: 'Sugar 00112233445566778899aabbccddeeff',
		});
		await expect(buildCoinflipTransactionTool(bet)).rejects.toThrow(/has expired/u);
		find.mockResolvedValue({
			termsId,
			allowances: [allowance(null, '1')],
			expiresAtMs: Date.now() + hourMs,
			name: 'Sugar 00112233445566778899aabbccddeeff',
		});
		await expect(buildCoinflipTransactionTool(bet)).rejects.toThrow(
			/is paused.*resume_play_session/u,
		);
	});

	it('reports the limits, the amount staked and the gas of the session', async () => {
		const { sugar, bundle } = setup();
		await expect(getPlaySessionTool({})).resolves.toMatchObject({
			structuredContent: { playSession: { status: 'closed', owner } },
		});

		const session = (await loadOrCreatePlaySessionSigner()).toSuiAddress();
		vi.spyOn(sugar, 'getPlaySession').mockResolvedValue({
			termsId,
			allowances: [allowance(session, '1')],
			expiresAtMs: Date.now() + hourMs,
			name: 'Sugar 00112233445566778899aabbccddeeff',
		});
		vi.spyOn(bundle.client.core, 'getBalance').mockResolvedValue({
			balance: { coinType: SUI, balance: '90000000', coinBalance: '0', addressBalance: '90000000' },
		});

		const { structuredContent } = await getPlaySessionTool({});

		expect(structuredContent).toMatchObject({
			playSession: {
				status: 'open',
				owner,
				sessionAddress: session,
				gasBalanceDisplay: '0.09',
				allowances: [
					{ coinType: SUI, stakeLimit: '5000000000', stakeLimitDisplay: '5', spentDisplay: '1.5' },
				],
			},
		});
		// Structured content is sent as JSON, which has no bigint.
		expect(() => JSON.stringify(structuredContent)).not.toThrow();
	});

	// Audit L4: a used-up session must not read as open.
	it('reports a session whose every limit is reached', async () => {
		const { sugar, bundle } = setup();
		const session = (await loadOrCreatePlaySessionSigner()).toSuiAddress();
		vi.spyOn(sugar, 'getPlaySession').mockResolvedValue({
			termsId,
			allowances: [{ ...allowance(session, '1'), status: 'limit-reached' }],
			expiresAtMs: Date.now() + hourMs,
			name: 'Sugar 00112233445566778899aabbccddeeff',
		});
		vi.spyOn(bundle.client.core, 'getBalance').mockResolvedValue({
			balance: { coinType: SUI, balance: '0', coinBalance: '0', addressBalance: '0' },
		});

		await expect(getPlaySessionTool({})).resolves.toMatchObject({
			structuredContent: {
				playSession: { status: 'limit-reached', allowances: [{ status: 'limit-reached' }] },
			},
		});
	});

	it('reports a paused session', async () => {
		const { sugar, bundle } = setup();
		await loadOrCreatePlaySessionSigner();
		vi.spyOn(sugar, 'getPlaySession').mockResolvedValue({
			termsId,
			allowances: [allowance(null, '1')],
			expiresAtMs: Date.now() + hourMs,
			name: 'Sugar 00112233445566778899aabbccddeeff',
		});
		vi.spyOn(bundle.client.core, 'getBalance').mockResolvedValue({
			balance: { coinType: SUI, balance: '0', coinBalance: '0', addressBalance: '0' },
		});

		await expect(getPlaySessionTool({})).resolves.toMatchObject({
			structuredContent: { playSession: { status: 'paused', allowances: [{ status: 'paused' }] } },
		});
	});

	it('pauses the session with its key and sends the gas back to the owner', async () => {
		const { sugar, submit } = setup();
		await expect(endPlaySessionTool({})).rejects.toThrow(/No play session is open/u);

		const session = (await loadOrCreatePlaySessionSigner()).toSuiAddress();
		const allowances = [allowance(session, '1')];
		vi.spyOn(sugar, 'getPlaySession').mockResolvedValue({
			termsId,
			allowances,
			expiresAtMs: Date.now() - 1,
			name: 'Sugar 00112233445566778899aabbccddeeff',
		});
		const end = vi.spyOn(sugar.tx.playSession, 'end');

		await expect(endPlaySessionTool({ network: 'testnet' })).resolves.toMatchObject({
			structuredContent: { playSession: { status: 'paused', owner, digest: 'offline' } },
		});
		expect(end).toHaveBeenCalledExactlyOnceWith({
			session,
			termsId,
			allowances,
			refund: { owner },
		});
		expect(submit.mock.lastCall?.[0].signer.toSuiAddress()).toBe(session);
	});

	it('pauses, resumes and closes the session from the paired wallet', async () => {
		const { sugar } = setup();
		await expect(pausePlaySessionTool({})).rejects.toThrow(/No play session is open/u);

		const session = (await loadOrCreatePlaySessionSigner()).toSuiAddress();
		const live = allowance(session, '1');
		const paused = allowance(null, '2');
		const find = vi.spyOn(sugar, 'getPlaySession').mockResolvedValue({
			termsId,
			allowances: [live, paused],
			expiresAtMs: live.expiresAtMs,
			name: live.name,
		});
		const pause = vi.spyOn(sugar.tx.playSession, 'pause');
		const resume = vi.spyOn(sugar.tx.playSession, 'resume');
		const revoke = vi.spyOn(sugar.tx.playSession, 'revoke');

		const paying = await pausePlaySessionTool({});
		expect(pause).toHaveBeenCalledExactlyOnceWith({ owner, termsId, allowances: [live] });
		expect(paying.structuredContent).toMatchObject({ mode: 'build', summary: { sender: owner } });
		expect(commandTargets(paying)).toEqual([`${playSessionPackage}::play_session::pause_session`]);

		const resuming = await resumePlaySessionTool({ mode: 'build' });
		expect(resume).toHaveBeenCalledExactlyOnceWith({ owner, termsId, allowances: [paused] });
		expect(commandTargets(resuming)).toEqual([
			`${playSessionPackage}::play_session::resume_session`,
		]);

		await closePlaySessionTool({});
		expect(revoke).toHaveBeenCalledExactlyOnceWith({ owner, allowances: [live, paused] });

		find.mockResolvedValue({
			termsId,
			allowances: [paused],
			expiresAtMs: live.expiresAtMs,
			name: live.name,
		});
		await expect(pausePlaySessionTool({})).rejects.toThrow(/nothing to pause/u);
		await expect(
			resumePlaySessionTool({ mode: 'execute', config: { packageIds: {} } }),
		).rejects.toThrow(/trusted Sugar SDK configuration/u);
	});
});
