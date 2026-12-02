// Copyright (c) Sugar
// SPDX-License-Identifier: Apache-2.0

import { normalizeStructTag } from '@mysten/sui/utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import * as runtime from '../../../src/runtime/index.js';
import * as shared from '../../../src/tools/handlers/shared.js';
import {
	fundSessionWalletTool,
	getExecutionStatusTool,
	getSessionWalletTool,
	getWalletBalancesTool,
	listWalletCoinsTool,
	setupSessionWalletTool,
	sugarLoginTool,
	sugarLogoutTool,
} from '../../../src/tools/handlers/wallet.js';
import { toolOutputSchema } from '../../../src/tools/schemas/output.js';
import * as utils from '../../../src/utils/index.js';
import * as wallet from '../../../src/wallet/index.js';

const testAddress = (fill: string) => `0x${fill.repeat(64)}`;
const pairedAddress = testAddress('a');
const sessionAddress = testAddress('b');
const expectedFundingUrl = `https://mcp.testnet.sugar.win/fund-session-wallet?destination=${sessionAddress}&owner=${pairedAddress}&network=testnet`;
const sessionWallet = {
	id: 'wallet-1',
	name: 'Daily bets',
	address: sessionAddress,
	createdAt: '2026-01-01T00:00:00Z',
	source: 'created' as const,
};

describe('wallet tools', () => {
	beforeEach(() => {
		vi.spyOn(wallet, 'createSessionWalletSetup').mockImplementation(() => Promise.resolve());
		vi.spyOn(wallet, 'listSessionWallets').mockResolvedValue([sessionWallet]);
		vi.spyOn(wallet, 'loadCredentials').mockResolvedValue({
			version: 1,
			defaultNetwork: 'testnet',
			profiles: {},
		});
		vi.spyOn(wallet, 'loadSessionWallet').mockResolvedValue(null);
		vi.spyOn(utils, 'runSugarCommand').mockReturnValue({ command: '', pid: undefined });
	});

	it('uses the originating network for status and config with a legacy network argument', async () => {
		const requestId = 'a'.repeat(32);
		vi.spyOn(wallet, 'refreshExecutionStatus').mockResolvedValue({
			requestId,
			network: 'testnet',
			status: 'unconfirmed',
			digest: 'submitted-digest',
		});

		const result = await getExecutionStatusTool({ requestId, network: 'mainnet' });

		expect(wallet.refreshExecutionStatus).toHaveBeenCalledExactlyOnceWith(requestId);
		expect(result.structuredContent).toMatchObject({
			network: 'testnet',
			config: { network: 'testnet' },
			execution: {
				requestId,
				network: 'testnet',
				status: 'unconfirmed',
				digest: 'submitted-digest',
			},
		});
	});

	describe('sugar_login', () => {
		it('starts the CLI login flow for the selected network', async () => {
			vi.mocked(utils.runSugarCommand).mockReturnValue({
				command: 'npx -y @sugarcasino/mcp@test login --network mainnet',
				pid: 1234,
			});

			const result = await sugarLoginTool({ network: 'mainnet' });
			const content = z
				.object({
					connection: z.object({ command: z.string(), pid: z.number(), status: z.string() }),
				})
				.parse(result.structuredContent);

			expect(utils.runSugarCommand).toHaveBeenCalledWith('login', '--network', 'mainnet');
			expect(content.connection).toMatchObject({
				command: 'npx -y @sugarcasino/mcp@test login --network mainnet',
				pid: 1234,
				status: 'pending',
			});
		});

		it('passes bridge options to the CLI login flow', async () => {
			vi.mocked(utils.runSugarCommand).mockReturnValue({
				command:
					'npx -y @sugarcasino/mcp@test login --network testnet --timeout-ms 1000 --max-body-bytes 2048',
				pid: 1234,
			});

			await sugarLoginTool({
				network: 'testnet',
				timeoutMs: 1000,
				maxBodyBytes: 2048,
				open: true,
			});

			expect(utils.runSugarCommand).toHaveBeenCalledWith(
				'login',
				'--network',
				'testnet',
				'--timeout-ms',
				'1000',
				'--max-body-bytes',
				'2048',
			);
		});
	});

	describe('setup_session_wallet', () => {
		it('opens setup in the local browser for the selected network', async () => {
			const result = await setupSessionWalletTool({
				network: 'testnet',
			});

			expect(wallet.createSessionWalletSetup).toHaveBeenCalledWith({
				accountUrl: 'https://mcp.testnet.sugar.win/account',
			});
			expect(result.structuredContent).toMatchObject({
				network: 'testnet',
				sessionWallet: {
					status: 'setup-pending',
				},
			});
		});
	});

	describe('sugar_logout', () => {
		it('starts the CLI logout flow for the selected network', async () => {
			vi.mocked(utils.runSugarCommand).mockReturnValue({
				command: 'npx -y @sugarcasino/mcp@test logout --network testnet',
				pid: 5678,
			});

			const result = await sugarLogoutTool({ network: 'testnet' });
			const content = z
				.object({
					connection: z.object({ command: z.string(), pid: z.number(), status: z.string() }),
				})
				.parse(result.structuredContent);

			expect(utils.runSugarCommand).toHaveBeenCalledWith('logout', '--network', 'testnet');
			expect(content.connection).toMatchObject({
				command: 'npx -y @sugarcasino/mcp@test logout --network testnet',
				pid: 5678,
				status: 'pending',
			});
		});

		it('passes bridge options to the CLI logout flow', async () => {
			vi.mocked(utils.runSugarCommand).mockReturnValue({
				command:
					'npx -y @sugarcasino/mcp@test logout --network mainnet --timeout-ms 1000 --max-body-bytes 2048',
				pid: 5678,
			});

			await sugarLogoutTool({
				network: 'mainnet',
				timeoutMs: 1000,
				maxBodyBytes: 2048,
				open: true,
			});

			expect(utils.runSugarCommand).toHaveBeenCalledWith(
				'logout',
				'--network',
				'mainnet',
				'--timeout-ms',
				'1000',
				'--max-body-bytes',
				'2048',
			);
		});
	});

	describe.each([
		{
			key: 'wallet',
			owner: pairedAddress,
			read: () => getWalletBalancesTool({ network: 'testnet', owner: pairedAddress }),
		},
		{
			key: 'sessionWallet',
			owner: sessionAddress,
			read: () => getSessionWalletTool({ network: 'testnet' }),
		},
	])('$key balance pagination', ({ key, owner, read }) => {
		it('looks up metadata for at most 50 unknown coin types', async () => {
			const bundle = runtime.createSugarClient({ network: 'testnet' });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			vi.spyOn(bundle.client.core, 'listBalances').mockResolvedValueOnce({
				balances: Array.from({ length: 60 }, (_, index) => ({
					balance: '1',
					addressBalance: '1',
					coinBalance: '0',
					coinType: `${owner}::token${index}::TOKEN`,
				})),
				cursor: null,
				hasNextPage: false,
			});
			const metadata = vi
				.spyOn(bundle.client.core, 'getCoinMetadata')
				.mockRejectedValue(new Error('Unavailable'));
			await read();
			expect(metadata).toHaveBeenCalledTimes(50);
		});

		it('preserves page order and unknown precision', async () => {
			const bundle = runtime.createSugarClient({ network: 'testnet' });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			const balance = { balance: '1000000', addressBalance: '1000000', coinBalance: '0' };
			const list = vi
				.spyOn(bundle.client.core, 'listBalances')
				.mockResolvedValueOnce({
					balances: [{ ...balance, coinType: bundle.config.sdk.coins.usdc.coinType }],
					cursor: 'next',
					hasNextPage: true,
				})
				.mockResolvedValueOnce({
					balances: [{ ...balance, coinType: `${owner}::token::UNKNOWN` }],
					cursor: null,
					hasNextPage: false,
				});
			vi.spyOn(bundle.client.core, 'getCoinMetadata').mockRejectedValue(new Error('Unavailable'));
			const result = await read();
			expect(list.mock.calls.map(([request]) => [request.owner, request.cursor])).toEqual([
				[owner, null],
				[owner, 'next'],
			]);
			expect(list.mock.calls[0]?.[0].signal).toBeInstanceOf(AbortSignal);
			expect(result.structuredContent).toMatchObject({
				[key]: {
					balances: [
						{ balanceDisplay: '1' },
						{ balanceDisplay: '1000000 base units', symbol: 'UNKNOWN' },
					],
				},
			});
		});

		it.each([null, ''])('rejects a nonterminal page with cursor %j', async (cursor) => {
			const bundle = runtime.createSugarClient({ network: 'testnet' });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			const list = vi.spyOn(bundle.client.core, 'listBalances').mockResolvedValueOnce({
				balances: [],
				hasNextPage: true,
				cursor,
			});
			await expect(read()).rejects.toThrow('missing or repeated wallet balance cursor');
			expect(list).toHaveBeenCalledOnce();
			expect(list.mock.calls[0]?.[0]).toMatchObject({ owner, cursor: null });
		});

		it('rejects a repeated wallet balance cursor before requesting that page again', async () => {
			const bundle = runtime.createSugarClient({ network: 'testnet' });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			const page = { balances: [], hasNextPage: true };
			const list = vi
				.spyOn(bundle.client.core, 'listBalances')
				.mockRejectedValue(new Error('Unexpected page request'))
				.mockResolvedValueOnce({ ...page, cursor: 'a' })
				.mockResolvedValueOnce({ ...page, cursor: 'b' })
				.mockResolvedValueOnce({ ...page, cursor: 'a' });

			await expect(read()).rejects.toThrow('missing or repeated wallet balance cursor');
			expect(list.mock.calls.map(([request]) => request.cursor)).toEqual([null, 'a', 'b']);
		});
	});

	it.each([
		{
			selection: 'default',
			filter: {},
			expected: `${pairedAddress}::token::CUSTOM`,
			display: '1000000',
		},
		{
			selection: 'short address',
			filter: { coinType: '0x5::token::USD' },
			expected: '0x5::token::USD',
			display: '1',
		},
		{
			selection: 'explicit',
			filter: { coinType: normalizeStructTag('0x5::token::USD') },
			expected: normalizeStructTag('0x5::token::USD'),
			display: '1',
		},
	])(
		'uses the $selection type for the coin query and its display',
		async ({ filter, expected: coinType, display }) => {
			const config = {
				coins: {
					sui: { coinType: `${pairedAddress}::token::CUSTOM`, decimals: 0 },
					usdc: { coinType: '0x5::token::USD', decimals: 6 },
				},
			};
			const bundle = runtime.createSugarClient({ network: 'testnet', config });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			const metadata = vi
				.spyOn(bundle.client.core, 'getCoinMetadata')
				.mockRejectedValue(new Error('Unavailable'));
			const list = vi.spyOn(bundle.client.core, 'listCoins').mockResolvedValue({
				objects: [
					{
						objectId: sessionAddress,
						version: '1',
						digest: 'digest',
						owner: { $kind: 'AddressOwner', AddressOwner: pairedAddress },
						type: `0x2::coin::Coin<${coinType}>`,
						balance: '1000000',
					},
				],
				cursor: null,
				hasNextPage: false,
			});
			const result = await listWalletCoinsTool({
				owner: pairedAddress,
				config,
				cursor: 'next',
				limit: 3,
				...filter,
			});
			expect(metadata).not.toHaveBeenCalled();
			expect(list).toHaveBeenCalledExactlyOnceWith({
				owner: pairedAddress,
				coinType,
				cursor: 'next',
				limit: 3,
			});
			expect(result.structuredContent).toMatchObject({
				wallet: { coins: [{ balanceDisplay: display }] },
			});
		},
	);

	describe('get_session_wallet', () => {
		const listBalances = vi.fn<runtime.SugarClientBundle['client']['core']['listBalances']>();
		beforeEach(() => {
			const bundle = runtime.createSugarClient({ network: 'testnet' });
			vi.spyOn(runtime, 'createSugarClient').mockReturnValue(bundle);
			vi.spyOn(bundle.client.core, 'listBalances').mockImplementation(listBalances);
			vi.spyOn(shared, 'resolveCoinDisplayMetadata').mockResolvedValue({
				symbol: 'SUI',
				decimals: 9,
			});
			listBalances.mockReset().mockResolvedValue({
				balances: [
					{
						coinType: '0x2::sui::SUI',
						balance: '1200000000',
						addressBalance: '1200000000',
						coinBalance: '0',
					},
				],
				cursor: null,
				hasNextPage: false,
			});
		});
		it('returns formatted balances and a paired-wallet funding URL', async () => {
			vi.mocked(wallet.loadCredentials).mockResolvedValue({
				version: 1,
				defaultNetwork: 'testnet',
				profiles: {
					testnet: {
						address: pairedAddress,
						walletType: 'wallet',
						frontendOrigin: 'https://mcp.testnet.sugar.win',
						connectedAt: sessionWallet.createdAt,
					},
				},
			});

			const result = await getSessionWalletTool({ network: 'testnet' });
			const content = z
				.object({
					sessionWallet: z.object({
						status: z.string(),
						selectedSessionWalletId: z.string(),
						name: z.string(),
						balances: z.array(z.object({ balanceDisplay: z.string(), symbol: z.string() })),
						funding: z.object({
							addressQrCodeDataUrl: z.string(),
							fundingUrl: z.string(),
							note: z.string(),
						}),
					}),
				})
				.parse(result.structuredContent);

			expect(content.sessionWallet.status).toBe('ready');
			expect(content.sessionWallet.selectedSessionWalletId).toBe('wallet-1');
			expect(content.sessionWallet.name).toBe('Daily bets');
			expect(content.sessionWallet.balances).toEqual([
				expect.objectContaining({ balanceDisplay: '1.2', symbol: 'SUI' }),
			]);
			expect(content.sessionWallet.funding.addressQrCodeDataUrl).toBe(
				utils.createQrCodeDataUrl({ text: sessionAddress }),
			);
			expect(content.sessionWallet.funding).toMatchObject({
				fundingUrl: expectedFundingUrl,
				note: 'Open the funding URL to select a coin and amount from the paired wallet, then approve the transfer in the browser.',
			});
		});

		it('returns a setup view model when no wallet exists', async () => {
			vi.mocked(wallet.listSessionWallets).mockResolvedValue([]);

			const result = await getSessionWalletTool({ network: 'testnet' });
			expect(wallet.createSessionWalletSetup).not.toHaveBeenCalled();
			expect(JSON.stringify(result)).not.toContain('setupUrl');
			expect(result.structuredContent).toMatchObject({
				sessionWallet: {
					status: 'setup-required',
					wallets: [],
					note: expect.stringContaining('shared by mainnet and testnet') as unknown,
				},
			});
		});

		it('selects a specific wallet from the returned snapshot', async () => {
			const secondWallet = { ...sessionWallet, id: 'wallet-2', address: testAddress('c') };
			const wallets = [sessionWallet, secondWallet];
			vi.mocked(wallet.listSessionWallets).mockResolvedValue(wallets);

			const result = await getSessionWalletTool({
				network: 'testnet',
				sessionWalletId: secondWallet.id,
			});

			expect(wallet.listSessionWallets).toHaveBeenCalledTimes(1);
			expect(wallet.loadSessionWallet).not.toHaveBeenCalled();
			expect(result.structuredContent).toMatchObject({
				sessionWallet: { status: 'ready', selectedSessionWalletId: secondWallet.id, wallets },
			});
			expect(listBalances.mock.calls[0]?.[0]).toMatchObject({
				owner: secondWallet.address,
				cursor: null,
			});
		});

		it('returns setup guidance for an unknown wallet ID', async () => {
			const result = await getSessionWalletTool({ network: 'testnet', sessionWalletId: 'missing' });
			expect(result.structuredContent).toMatchObject({
				sessionWallet: { status: 'setup-required', wallets: [sessionWallet] },
			});
			expect(listBalances).not.toHaveBeenCalled();
		});

		it('loads every balance page', async () => {
			listBalances
				.mockResolvedValueOnce({
					balances: [
						{
							coinType: '0x2::sui::SUI',
							balance: '1000000000',
							addressBalance: '1000000000',
							coinBalance: '0',
						},
					],
					cursor: 'next-page',
					hasNextPage: true,
				})
				.mockResolvedValueOnce({
					balances: [
						{
							coinType: '0x3::usdc::USDC',
							balance: '2500000',
							addressBalance: '2500000',
							coinBalance: '0',
						},
					],
					cursor: null,
					hasNextPage: false,
				});

			const result = await getSessionWalletTool({ network: 'testnet' });
			const content = z
				.object({
					sessionWallet: z.object({ balances: z.array(z.object({ coinType: z.string() })) }),
				})
				.parse(result.structuredContent);

			expect(listBalances.mock.calls.map(([request]) => [request.owner, request.cursor])).toEqual([
				[sessionAddress, null],
				[sessionAddress, 'next-page'],
			]);
			expect(content.sessionWallet.balances).toHaveLength(2);
		});

		it('explains how to enable funding when no wallet is paired', async () => {
			const result = await getSessionWalletTool({ network: 'testnet' });
			const content = z
				.object({
					sessionWallet: z.object({
						funding: z.object({ fundingUrl: z.string().optional(), note: z.string() }),
					}),
				})
				.parse(result.structuredContent);

			expect(content.sessionWallet.funding).not.toHaveProperty('fundingUrl');
			expect(content.sessionWallet.funding.note).toBe(
				'Pair a wallet on testnet with "sugar_login" before opening the funding flow.',
			);
		});

		it('returns JSON-safe structured content when no wallet is paired', async () => {
			const result = await getSessionWalletTool({ network: 'testnet' });

			expect(toolOutputSchema.safeParse(result.structuredContent).success).toBe(true);
		});
	});

	describe('fund_session_wallet', () => {
		it('returns a prefilled funding URL only when both wallets exist', async () => {
			vi.mocked(wallet.loadCredentials).mockResolvedValue({
				version: 1,
				defaultNetwork: 'testnet',
				profiles: {
					testnet: {
						address: pairedAddress,
						walletType: 'wallet',
						frontendOrigin: 'https://mcp.testnet.sugar.win',
						connectedAt: sessionWallet.createdAt,
					},
				},
			});
			vi.mocked(wallet.loadSessionWallet).mockResolvedValue(sessionWallet);

			const result = await fundSessionWalletTool({ network: 'testnet' });
			expect(result.structuredContent).toMatchObject({
				sessionWallet: {
					fundingUrl: expectedFundingUrl,
					note: 'Open this URL to select a coin and amount from the connected wallet. The transfer is reviewed and signed in the browser.',
				},
			});
		});

		it('requires a paired wallet', async () => {
			vi.mocked(wallet.loadSessionWallet).mockResolvedValue(sessionWallet);

			await expect(fundSessionWalletTool({ network: 'testnet' })).rejects.toThrow(
				'Call "sugar_login" first',
			);
		});
	});
});
